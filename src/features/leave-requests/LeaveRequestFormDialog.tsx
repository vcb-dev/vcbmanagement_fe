import { Info, Loader2, Paperclip, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DateInput } from '@/components/date-input'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAttendanceToday } from '@/features/attendance/use-attendance'
import { useMe } from '@/features/auth/use-auth'
import { getApiErrorMessage } from '@/lib/api-client'
import { FEATURES } from '@/lib/features'
import { formatDayMonth, formatWorkDate, todayYmd } from '@/lib/format'
import { ROLE_LABEL } from '@/lib/user-display'
import { cn } from '@/lib/utils'
import { AttachmentDropzone } from './AttachmentDropzone'
import { LateQuotaCard } from './LateQuotaCard'
import {
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_MB,
  OFFSITE_LABEL,
  SHIFT_LABEL,
  TYPE_META,
  TYPE_ORDER,
  excuseDurationLabel,
  fileSizeLabel,
  formatNumber,
  isOnlineKind,
} from './leave-request-format'
import {
  endTimeOf,
  leaveDaysBetween,
  leaveEnd,
  returnToWork,
  startHalfAt,
  startTimeOf,
  sundaysBetween,
  type EndPart,
  type SundayRule,
} from './leave-range'
import {
  MAX_OFFSITE_DAYS,
  endOfShiftAt,
  endOfWorkday,
  endsMidShift,
  isOffsiteDayOff,
  requestMinutes,
  spanDays,
  splitOffsiteDays,
} from './offsite-range'
import type { LeaveRequestAttachment, LeaveRequestDetail, LeaveRequestType, OffsiteWorkKind } from './leave-requests.types'
import {
  attachmentUrl,
  useApprovers,
  useCreateLeaveRequest,
  useLeaveEditOptions,
  useLeaveRequestOptions,
  useUpdateLeaveRequest,
} from './use-leave-requests'

const LAST_APPROVER_KEY = 'vcb.leave-requests.approver'
/** Ô chọn người duyệt đang tạm ẩn (bật lại ở lib/features.ts). */
const PICK_APPROVER = FEATURES.leaveApproverPicker
const QUICK_DAYS = [0.5, 1, 2, 3]
/** Như máy chủ: mỗi đơn nghỉ phép tối đa 60 ngày. */
const MAX_LEAVE_DAYS = 60
/** Đi muộn / về sớm: nhập theo phút (mặc định) hoặc theo giờ, gửi lên luôn là số phút. */
type ExcuseUnit = 'minute' | 'hour'
const EXCUSE_UNIT: Record<ExcuseUnit, { title: string; label: string; picks: number[]; perUnit: number }> = {
  minute: { title: 'Phút', label: 'phút', picks: [15, 30, 45, 60], perUnit: 1 },
  hour: { title: 'Giờ', label: 'giờ', picks: [0.5, 1, 1.5, 2], perUnit: 60 },
}
const MAX_EXCUSE_MINUTES = 8 * 60
const DEFAULT_EXCUSE_MINUTES = 60
/** "1,5" hay "1.5" → 1.5; rỗng → NaN. */
const parseDecimal = (s: string) => (s.trim() ? Number(s.trim().replace(',', '.')) : NaN)

const DATE_LABEL: Record<LeaveRequestType, [string, string]> = {
  leave: ['Nghỉ từ ngày', 'Từ giờ'],
  late_arrival: ['Ngày đi muộn', 'Giờ dự kiến đến'],
  early_leave: ['Ngày về sớm', 'Giờ ra về'],
  offsite: ['Ngày bắt đầu', 'Giờ bắt đầu'],
}

function readLastApprover(): string {
  try {
    return localStorage.getItem(LAST_APPROVER_KEY) ?? ''
  } catch {
    return ''
  }
}

function saveLastApprover(id: string) {
  try {
    localStorage.setItem(LAST_APPROVER_KEY, id)
  } catch {
    // Không lưu được thì lần sau chọn lại, không ảnh hưởng gửi đơn.
  }
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Nhóm lựa chọn dạng thẻ, bấm để chọn một. */
function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  columns = 2,
}: {
  label: string
  value: T | null
  options: { value: T; title: string; hint?: string; disabled?: boolean }[]
  onChange: (value: T) => void
  columns?: 1 | 2
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('grid gap-2', columns === 2 && 'sm:grid-cols-2')}>
      {options.map((o) => {
        const checked = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex min-h-11 flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors',
              'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
              checked ? 'border-primary bg-primary/5 ring-1 ring-primary dark:bg-primary/10' : 'hover:bg-muted/50',
            )}
          >
            <span className="text-sm font-medium">{o.title}</span>
            {o.hint && <span className="text-xs text-muted-foreground">{o.hint}</span>}
          </button>
        )
      })}
    </div>
  )
}

function QuickPicks({ values, current, unit, onPick }: { values: number[]; current: number; unit: string; onPick: (n: number) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {values.map((n) => (
        <Button
          key={n}
          type="button"
          size="sm"
          variant={current === n ? 'default' : 'outline'}
          className="h-7 text-xs"
          onClick={() => onPick(n)}
        >
          {formatNumber(n)} {unit}
        </Button>
      ))}
    </div>
  )
}

/** File đã có trên đơn đang sửa: bấm × để bỏ, bỏ nhầm thì hoàn tác được tới khi lưu. */
function ExistingAttachments({
  requestId,
  attachments,
  removed,
  onChange,
  disabled,
}: {
  requestId: string
  attachments: LeaveRequestAttachment[]
  removed: string[]
  onChange: (removed: string[]) => void
  disabled?: boolean
}) {
  return (
    <ul className="space-y-1.5">
      {attachments.map((f) => {
        const gone = removed.includes(f.id)
        return (
          <li key={f.id} className={cn('flex items-center gap-2.5 rounded-md border p-1.5 pr-2 text-xs', gone && 'border-dashed')}>
            <span className="flex size-9 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
              <Paperclip className="size-4" />
            </span>
            {gone ? (
              <span className="min-w-0 flex-1 truncate text-muted-foreground line-through">{f.fileName}</span>
            ) : (
              <a
                href={attachmentUrl(requestId, f.id)}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 flex-1 truncate text-primary hover:underline"
              >
                {f.fileName}
              </a>
            )}
            <span className="shrink-0 text-muted-foreground tabular-nums">{gone ? 'Sẽ bỏ' : fileSizeLabel(f.sizeBytes)}</span>
            <button
              type="button"
              aria-label={gone ? `Giữ lại ${f.fileName}` : `Bỏ ${f.fileName}`}
              disabled={disabled}
              onClick={() => onChange(gone ? removed.filter((id) => id !== f.id) : [...removed, f.id])}
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:p-2"
            >
              {gone ? <Undo2 className="size-3.5" /> : <X className="size-3.5" />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Form xin phép thay cho form Lark: họ tên, mã nhân viên lấy từ tài khoản đăng nhập; các trường riêng hiện theo hình thức.
 * Như form Lark, mọi trường hiện ra đều bắt buộc, trừ file xác nhận duyệt nghỉ của quản lý (chọn, dán hoặc kéo thả, lưu trên R2).
 * `request`: sửa đơn đó thay vì tạo mới. Người gửi sửa đơn đang chờ; admin, quản lý sửa đơn đã duyệt của nhân sự, khi đó giờ ca,
 * loại nhân sự và cách tính Chủ nhật lấy theo người gửi đơn.
 */
export function LeaveRequestFormDialog({
  open,
  onOpenChange,
  onCreated,
  request,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: (detail: LeaveRequestDetail) => void
  request?: LeaveRequestDetail
}) {
  const editing = !!request
  const { data: me } = useMe()
  const { data: today } = useAttendanceToday()
  const { data: approvers = [], isLoading: approversLoading } = useApprovers(open && !editing && PICK_APPROVER)
  const create = useCreateLeaveRequest()
  const update = useUpdateLeaveRequest()
  const saving = create.isPending || update.isPending
  const { data: ownOptions } = useLeaveRequestOptions(open && !editing)
  const { data: editOptions } = useLeaveEditOptions(open && request ? request.id : null)
  const options = editing ? editOptions : ownOptions
  const offsiteAllowed = options?.offsiteAllowed ?? true
  /** Kinh doanh đi làm Chủ nhật: số ngày nghỉ tính cả Chủ nhật, nghỉ Chủ nhật thì đúng Chủ nhật. */
  const includeSundays = options?.leaveIncludesSundays ?? request?.includeSundays ?? false
  /** Chủ nhật được tính vào số ngày nghỉ: mọi Chủ nhật (Kinh doanh), hoặc chỉ Chủ nhật làm bù (công ty đi làm). */
  const sundayRule = useMemo<SundayRule>(
    () => includeSundays || new Set(options?.makeupSundays ?? []),
    [includeSundays, options?.makeupSundays],
  )

  /** Chủ nhật làm bù cho thứ 7 thì về theo giờ thứ 7 (Kinh doanh không theo làm bù). */
  const saturdayMakeups = useMemo(() => (includeSundays ? [] : options?.saturdayMakeups), [includeSundays, options?.saturdayMakeups])

  const schedule = editing ? editOptions?.schedule : today?.schedule
  const isPartTime = (request ? request.user.employmentType : me?.employmentType) === 'part_time'
  /** Admin, quản lý sửa đơn của nhân sự khác. */
  const forOther = !!request && !!me && request.user.id !== me.id

  const [type, setType] = useState<LeaveRequestType>('leave')
  const [startDate, setStartDate] = useState(todayYmd())
  const [startTime, setStartTime] = useState('08:00')
  const [leaveDays, setLeaveDays] = useState(1)
  const [deduct, setDeduct] = useState<boolean | null>(null)
  const [handover, setHandover] = useState('')
  const [excuseUnit, setExcuseUnit] = useState<ExcuseUnit>('minute')
  const [excuseValue, setExcuseValue] = useState(String(DEFAULT_EXCUSE_MINUTES))
  const [offsiteKind, setOffsiteKind] = useState<OffsiteWorkKind | null>(null)
  const [endDate, setEndDate] = useState(todayYmd())
  /** Giờ kết thúc người dùng tự nhập; null = theo giờ hết ca (xem `endTime`), đổi ngày thì đổi theo. */
  const [pickedEndTime, setPickedEndTime] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [approverId, setApproverId] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [removedFiles, setRemovedFiles] = useState<string[]>([])
  const [acknowledged, setAcknowledged] = useState(false)
  /** Bản đơn lúc mở form: lưu mà đơn đã bị người khác sửa thì máy chủ báo lỗi thay vì ghi đè. */
  const [seenEditedAt, setSeenEditedAt] = useState('')
  /** Giờ mặc định theo ca của người gửi: về sớm lấy giờ hết ca chiều, còn lại lấy giờ vào ca sáng. */
  const defaultTime = (t: LeaveRequestType) =>
    (t === 'early_leave' ? schedule?.afternoonEnd : schedule?.morningStart)?.slice(0, 5) ?? (t === 'early_leave' ? '17:30' : '08:00')

  // Xoá form mỗi lần mở; sửa đơn thì điền sẵn nội dung đang có.
  useEffect(() => {
    if (!open) return
    setFiles([])
    setRemovedFiles([])
    if (request) {
      setType(request.type)
      setStartDate(request.startDate)
      setStartTime(request.startTime)
      setLeaveDays(request.leaveDays ?? 1)
      setDeduct(request.deductAnnualLeave)
      setHandover(request.handover ?? '')
      setExcuseUnit('minute')
      setExcuseValue(String(request.hours ? Math.round(request.hours * 60) : DEFAULT_EXCUSE_MINUTES))
      setOffsiteKind(request.offsiteKind)
      setEndDate(request.endDate ?? request.startDate)
      setPickedEndTime(request.endTime ?? null)
      setReason(request.reason)
      setSeenEditedAt(request.editedAt ?? '')
      return
    }
    setType('leave')
    setStartDate(todayYmd())
    setStartTime(defaultTime('leave'))
    setLeaveDays(1)
    setDeduct(null)
    setHandover('')
    setExcuseUnit('minute')
    setExcuseValue(String(DEFAULT_EXCUSE_MINUTES))
    setOffsiteKind(null)
    setEndDate(todayYmd())
    setPickedEndTime(null)
    setReason('')
    setAcknowledged(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Chọn sẵn người duyệt lần trước (nếu vẫn còn trong danh sách).
  useEffect(() => {
    if (!open || editing || !PICK_APPROVER || approversLoading) return
    const last = readLastApprover()
    setApproverId(approvers.some((a) => a.id === last) ? last : approvers.length === 1 ? approvers[0].id : '')
  }, [open, editing, approversLoading, approvers])

  function changeType(next: LeaveRequestType) {
    setType(next)
    setStartTime(request?.type === next ? request.startTime : defaultTime(next))
  }

  /** Đơn ngoài văn phòng một ngày thì ngày kết thúc đi theo ngày bắt đầu; nhiều ngày thì chỉ dời khi nằm trước ngày bắt đầu. */
  function changeStartDate(next: string) {
    if (endDate === startDate || endDate < next) setEndDate(next)
    setStartDate(next)
  }

  /** Cùng luật với máy chủ: trước giờ ra ca sáng là ca sáng; có ca tối thì từ giờ ra ca chiều trở đi là ca tối. */
  const shiftHint = useMemo(() => {
    if (!schedule || !/^\d{2}:\d{2}$/.test(startTime)) return null
    const minutes = toMinutes(startTime)
    if (minutes < toMinutes(schedule.morningEnd.slice(0, 5))) return 'ca sáng'
    return schedule.evening && minutes >= toMinutes(schedule.afternoonEnd.slice(0, 5)) ? 'ca tối' : 'ca chiều'
  }, [schedule, startTime])

  /**
   * Nghỉ phép: máy chủ chỉ nhận ngày, giờ bắt đầu và số ngày, nên "nghỉ đến" luôn suy ra từ số ngày (cùng cách tính với
   * máy chủ, xem leave-range.ts). Chọn ngày / buổi nghỉ đến thì đổi lại số ngày; đổi giờ bắt đầu thì giữ số ngày.
   */
  const startHalf = startHalfAt(/^\d{2}:\d{2}$/.test(startTime) ? startTime : '08:00', schedule?.morningEnd)
  const leaveTo = useMemo(
    () => (type === 'leave' ? leaveEnd(startDate, startHalf, leaveDays, sundayRule) : null),
    [type, startDate, startHalf, leaveDays, sundayRule],
  )
  const backAt = leaveTo ? returnToWork(leaveTo, sundayRule) : null
  const skippedSundays = leaveTo ? sundaysBetween(startDate, leaveTo.date, sundayRule) : []
  /** Chủ nhật làm bù nằm trong khoảng nghỉ: tính như ngày thường. */
  const makeupSundays =
    leaveTo && !includeSundays ? (options?.makeupSundays ?? []).filter((d) => d >= startDate && d <= leaveTo.date) : []

  function changeLeaveEnd(date: string, part: EndPart) {
    if (!date) return
    const days = leaveDaysBetween(startDate, startHalf, date, part, sundayRule)
    if (days === null) {
      toast.error('Thời gian nghỉ đến phải sau lúc bắt đầu nghỉ.')
      return
    }
    setLeaveDays(days)
  }

  /** Mặc định làm ngoài tới hết ngày; part-time tính công theo giờ trên đơn nên đơn một ngày chỉ tới hết ca lúc bắt đầu. */
  const endTime =
    pickedEndTime ??
    (isPartTime && endDate === startDate ? endOfShiftAt(startDate, startTime, schedule) : endOfWorkday(endDate, schedule, saturdayMakeups))
  /** Ngoài văn phòng: các ngày được tính và ngày nghỉ bị bỏ; `error` khi khoảng thời gian chưa hợp lệ. */
  const offsite = useMemo(() => {
    if (type !== 'offsite' || !startDate || !startTime || !endDate || !endTime) return null
    if (`${endDate} ${endTime}` <= `${startDate} ${startTime}`) return { error: 'Thời gian kết thúc phải sau thời gian bắt đầu.' }
    if (spanDays(startDate, endDate) > MAX_OFFSITE_DAYS) {
      return { error: `Mỗi đơn làm việc ngoài văn phòng tối đa ${MAX_OFFSITE_DAYS} ngày.` }
    }
    const { counted, skipped } = splitOffsiteDays(startDate, endDate, options?.calendar, includeSundays)
    return {
      error: null,
      counted,
      skipped,
      /** Ngày bắt đầu / kết thúc rơi vào ngày nghỉ: vẫn tính, chỉ nhắc để người gửi kiểm tra lại. */
      onDayOff: [...new Set([startDate, endDate])].filter((d) => isOffsiteDayOff(d, options?.calendar, includeSundays)),
      punchBefore: !!schedule && startTime > schedule.morningStart.slice(0, 5),
      punchAfter: endsMidShift(endDate, endTime, schedule, saturdayMakeups),
      /** Part-time: số giờ được tính theo giờ trên đơn. */
      hours:
        isPartTime && schedule
          ? requestMinutes(counted, { date: startDate, time: startTime }, { date: endDate, time: endTime }, schedule)
          : null,
    }
  }, [type, startDate, startTime, endDate, endTime, options?.calendar, includeSundays, schedule, saturdayMakeups, isPartTime])

  /** Số phút xin phép theo ô nhập và đơn vị đang chọn. */
  const excuseMinutes = Math.round(parseDecimal(excuseValue) * EXCUSE_UNIT[excuseUnit].perUnit)

  /** Đổi đơn vị thì đổi luôn số trong ô cho cùng khoảng thời gian. */
  function changeExcuseUnit(next: ExcuseUnit) {
    if (next === excuseUnit) return
    setExcuseUnit(next)
    if (excuseMinutes > 0) setExcuseValue(String(Math.round((excuseMinutes / EXCUSE_UNIT[next].perUnit) * 100) / 100))
  }

  const [dateLabel, timeLabel] = DATE_LABEL[type]
  const excuse = type === 'late_arrival' || type === 'early_leave'
  /** Số file đã có trên đơn đang sửa mà chưa bấm bỏ. */
  const keptFiles = (request?.attachments ?? []).filter((f) => !removedFiles.includes(f.id)).length
  /** Các trường bắt buộc còn trống, theo thứ tự trên form. */
  const missingFields = [
    !startDate && dateLabel.toLowerCase(),
    !startTime && timeLabel.toLowerCase(),
    type === 'leave' && !(leaveDays > 0) && 'số ngày nghỉ',
    type === 'leave' && deduct === null && 'có trừ phép năm không',
    type === 'leave' && !handover.trim() && 'người nhận bàn giao',
    excuse && !(excuseMinutes > 0) && 'thời gian xin phép',
    type === 'offsite' && !endDate && 'ngày kết thúc',
    type === 'offsite' && !endTime && 'giờ kết thúc',
    type === 'offsite' && !offsiteKind && 'chi tiết công việc bên ngoài',
    !reason.trim() && 'lý do xin phép',
    !editing && PICK_APPROVER && !approverId && 'quản lý trực tiếp',
    !editing && !acknowledged && 'xác nhận đã nắm rõ quy định',
  ].filter((f): f is string => typeof f === 'string')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (missingFields.length) {
      toast.error(`Còn thiếu: ${missingFields.join(', ')}.`)
      return
    }
    // Bỏ một file, thêm đủ 3 file rồi hoàn tác thì quá số file.
    if (keptFiles + files.length > MAX_ATTACHMENTS) {
      toast.error(`Đính kèm tối đa ${MAX_ATTACHMENTS} file, tính cả file đã có trên đơn.`)
      return
    }
    if (type === 'leave' && leaveDays > MAX_LEAVE_DAYS) {
      toast.error(`Mỗi đơn nghỉ phép tối đa ${MAX_LEAVE_DAYS} ngày.`)
      return
    }
    if (excuse && excuseMinutes > MAX_EXCUSE_MINUTES) {
      toast.error(`Thời gian xin phép tối đa ${MAX_EXCUSE_MINUTES} phút (8 giờ).`)
      return
    }
    if (offsite?.error) {
      toast.error(offsite.error)
      return
    }
    const fields = {
      type,
      reason: reason.trim(),
      startDate,
      startTime,
      attachments: files,
      ...(type === 'leave' ? { leaveDays, deductAnnualLeave: deduct!, handover: handover.trim() } : {}),
      ...(excuse ? { minutes: excuseMinutes } : {}),
      ...(type === 'offsite' ? { offsiteKind: offsiteKind!, endDate, endTime } : {}),
    }
    try {
      if (request) {
        await update.mutateAsync({ ...fields, id: request.id, removeAttachments: removedFiles, seenEditedAt })
      } else {
        const res = await create.mutateAsync({ ...fields, approverId: PICK_APPROVER ? approverId : undefined, acknowledged })
        if (PICK_APPROVER) saveLastApprover(approverId)
        onCreated?.(res.data)
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-hidden p-0 sm:max-w-xl">
        <form onSubmit={submit} className="flex max-h-[92dvh] min-h-0 flex-col">
          <DialogHeader className="border-b px-5 pt-5 pb-4">
            <DialogTitle>
              {request ? (forOther ? `Sửa đơn của ${request.user.name}` : 'Sửa đơn xin phép') : 'Tạo đơn xin phép'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {request ? (
                request.status === 'approved' ? (
                  <>
                    Đơn đã duyệt, lưu xong vẫn là Đã duyệt. Phép năm và công được tính lại theo nội dung mới, {request.user.name} nhận
                    được thông báo.
                  </>
                ) : (
                  <>Đơn đang chờ duyệt. Lưu xong, người duyệt nhận được thông báo đơn vừa sửa.</>
                )
              ) : (
                <>
                  Đơn gửi tới {PICK_APPROVER ? 'quản lý trực tiếp' : 'các leader và quản lý'} để duyệt. Các trường đều bắt buộc, trừ
                  file xác nhận của quản lý. Họ tên và mã nhân viên lấy theo tài khoản của bạn
                  {me ? ` (${me.fullName || me.email})` : ''}.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <section className="space-y-2">
              <Label className="text-xs font-medium">Hình thức</Label>
              <div role="radiogroup" aria-label="Hình thức" className="grid grid-cols-2 gap-2">
                {TYPE_ORDER.map((t) => {
                  const meta = TYPE_META[t]
                  const checked = type === t
                  const disabled = t === 'offsite' && !offsiteAllowed
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      disabled={disabled}
                      onClick={() => changeType(t)}
                      className={cn(
                        'flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors',
                        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
                        checked ? 'border-primary bg-primary/5 ring-1 ring-primary dark:bg-primary/10' : 'hover:bg-muted/50',
                      )}
                    >
                      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-md', meta.tone)}>
                        <meta.icon className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm leading-tight font-medium">{meta.label}</span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                          {disabled ? 'Kinh doanh không làm việc ngoài văn phòng' : meta.hint}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>

            {/* min-w-0: ô ngày / giờ gốc của trình duyệt có bề rộng tối thiểu riêng, không chặn thì tràn sang cột bên cạnh. */}
            <section className="grid grid-cols-2 gap-3">
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs font-medium">{dateLabel}</Label>
                {/* Ngày dạng 03/12/2026 ở mọi máy: Android / iPhone tự vẽ "ngày 3 thg 12, 2026", dài quá ô. */}
                <DateInput aria-label={dateLabel} value={startDate} onChange={changeStartDate} className="flex w-full" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="lr-time" className="text-xs font-medium">
                  {timeLabel}
                </Label>
                <Input
                  id="lr-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                  className="block appearance-none"
                />
              </div>
              {type === 'offsite' && (
                <>
                  <div className="min-w-0 space-y-1.5">
                    <Label className="text-xs font-medium">Ngày kết thúc</Label>
                    <DateInput aria-label="Ngày kết thúc" value={endDate} min={startDate} onChange={setEndDate} className="flex w-full" />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="lr-end-time" className="text-xs font-medium">
                      Giờ kết thúc
                    </Label>
                    <Input
                      id="lr-end-time"
                      type="time"
                      value={endTime}
                      onChange={(e) => setPickedEndTime(e.target.value)}
                      required
                      className="block appearance-none"
                    />
                  </div>
                  {offsite && (
                    <div
                      className={cn(
                        'col-span-2 rounded-lg border px-3 py-2 text-xs leading-relaxed',
                        offsite.error !== null ? 'border-destructive/50 bg-destructive/5 text-destructive' : 'bg-muted/40',
                      )}
                    >
                      {offsite.error !== null ? (
                        <p>{offsite.error}</p>
                      ) : (
                        <>
                          <p>
                            Làm ngoài văn phòng <span className="font-medium">{offsite.counted.length} ngày</span>: từ{' '}
                            <span className="font-medium">
                              {startTime} {formatWorkDate(startDate)}
                            </span>{' '}
                            đến{' '}
                            <span className="font-medium">
                              {endTime} {formatWorkDate(endDate)}
                            </span>
                            .{offsite.skipped.length > 0 && ` Không tính ngày nghỉ ${offsite.skipped.map(formatDayMonth).join(', ')}.`}
                          </p>
                          {offsite.hours &&
                            (offsite.hours.total > 0 ? (
                              <p>
                                Được tính <span className="font-medium">{excuseDurationLabel(offsite.hours.total / 60)}</span>
                                {offsiteKind && (isOnlineKind(offsiteKind) ? ' online' : ' offline')}
                                {offsite.hours.shifts.length > 0
                                  ? `: ${offsite.hours.shifts.map((s) => `${SHIFT_LABEL[s.shift].toLowerCase()} ${excuseDurationLabel(s.minutes / 60)}`).join(', ')}.`
                                  : ', mỗi ngày tối đa 2 ca.'}
                              </p>
                            ) : (
                              <p className="text-amber-700 dark:text-amber-400">
                                Khoảng giờ này không trùng ca làm nào nên không được tính giờ. Hãy kiểm tra lại giờ bắt đầu và kết thúc.
                              </p>
                            ))}
                          {offsite.onDayOff.length > 0 && (
                            <p className="text-amber-700 dark:text-amber-400">
                              {offsite.onDayOff.map((d) => formatWorkDate(d)).join(' và ')} là ngày nghỉ của công ty nhưng vẫn được tính vì
                              là ngày bắt đầu hoặc kết thúc của đơn.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
              {shiftHint && type !== 'leave' && type !== 'offsite' && (
                <p className="col-span-2 -mt-1 text-xs text-muted-foreground">Tính vào {shiftHint} ngày đó.</p>
              )}
            </section>

            {type === 'leave' && (
              <section className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <Label className="text-xs font-medium">Nghỉ đến ngày</Label>
                    <DateInput
                      aria-label="Nghỉ đến ngày"
                      value={leaveTo?.date ?? ''}
                      min={startDate}
                      onChange={(date) => changeLeaveEnd(date, leaveTo?.part ?? 'full')}
                      className="flex w-full"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="lr-end-part" className="text-xs font-medium">
                      Đến
                    </Label>
                    <Select
                      value={leaveTo?.part ?? 'full'}
                      onValueChange={(part) => changeLeaveEnd(leaveTo?.date ?? startDate, part as EndPart)}
                    >
                      <SelectTrigger id="lr-end-part" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="morning">
                          Hết buổi sáng{schedule ? ` (${endTimeOf({ date: leaveTo?.date ?? startDate, part: 'morning' }, schedule)})` : ''}
                        </SelectItem>
                        <SelectItem value="full">
                          Hết ngày{schedule ? ` (${endTimeOf({ date: leaveTo?.date ?? startDate, part: 'full' }, schedule, saturdayMakeups)})` : ''}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lr-days" className="text-xs font-medium">
                    Số ngày nghỉ
                  </Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      id="lr-days"
                      type="number"
                      inputMode="decimal"
                      min={0.5}
                      max={60}
                      step={0.5}
                      value={Number.isNaN(leaveDays) ? '' : leaveDays}
                      onChange={(e) => setLeaveDays(parseFloat(e.target.value))}
                      className="w-24"
                    />
                    <QuickPicks values={QUICK_DAYS} current={leaveDays} unit="ngày" onPick={setLeaveDays} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tính theo 0,5 ngày, {includeSundays ? 'tính cả Chủ nhật' : 'không tính Chủ nhật (trừ Chủ nhật làm bù)'}. Nhập số
                    ngày thì ngày nghỉ đến tự tính, chọn ngày nghỉ đến thì số ngày tự tính.
                  </p>
                  {leaveTo && backAt && (
                    <div
                      className={cn(
                        'rounded-lg border px-3 py-2 text-xs leading-relaxed',
                        leaveDays > MAX_LEAVE_DAYS ? 'border-destructive/50 bg-destructive/5 text-destructive' : 'bg-muted/40',
                      )}
                    >
                      <p>
                        Nghỉ <span className="font-medium">{formatNumber(leaveDays)} ngày</span>: từ{' '}
                        <span className="font-medium">
                          {startTime} {formatWorkDate(startDate)}
                        </span>{' '}
                        đến{' '}
                        <span className="font-medium">
                          {schedule ? endTimeOf(leaveTo, schedule, saturdayMakeups) : leaveTo.part === 'morning' ? 'hết buổi sáng' : 'hết ngày'}{' '}
                          {formatWorkDate(leaveTo.date)}
                        </span>
                        .
                      </p>
                      <p>
                        Đi làm lại:{' '}
                        <span className="font-medium">
                          {schedule ? startTimeOf(backAt.half, schedule) : backAt.half === 'morning' ? 'buổi sáng' : 'buổi chiều'}{' '}
                          {formatWorkDate(backAt.date)}
                        </span>
                        .
                        {skippedSundays.length > 0 && ` Không tính Chủ nhật ${skippedSundays.map(formatDayMonth).join(', ')}.`}
                        {makeupSundays.length > 0 &&
                          ` Chủ nhật ${makeupSundays.map(formatDayMonth).join(', ')} là ngày làm bù: tính như ngày thường, công và phép tính vào tháng của ngày được bù.`}
                      </p>
                      {leaveDays > MAX_LEAVE_DAYS && <p>Mỗi đơn nghỉ phép tối đa {MAX_LEAVE_DAYS} ngày.</p>}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Trừ vào ngày nghỉ phép năm?</Label>
                  <ChoiceGroup
                    label="Trừ vào ngày nghỉ phép năm"
                    value={deduct === null ? null : deduct ? 'yes' : 'no'}
                    onChange={(v) => setDeduct(v === 'yes')}
                    options={[
                      {
                        value: 'yes',
                        title: 'Có',
                        hint: isPartTime ? 'Part-time không có phép năm' : 'Nghỉ có hưởng lương',
                        disabled: isPartTime,
                      },
                      { value: 'no', title: 'Không', hint: 'Nghỉ không lương' },
                    ]}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lr-handover" className="text-xs font-medium">
                    Công việc đã bàn giao cho ai trong thời gian nghỉ?
                  </Label>
                  <Input
                    id="lr-handover"
                    value={handover}
                    onChange={(e) => setHandover(e.target.value)}
                    maxLength={300}
                    placeholder="Họ tên + mã nhân viên người tiếp nhận"
                  />
                </div>
              </section>
            )}

            {(type === 'late_arrival' || type === 'early_leave') && (
              <section className="space-y-1.5">
                <Label htmlFor="lr-excuse" className="text-xs font-medium">
                  Thời gian {type === 'late_arrival' ? 'đi muộn' : 'về sớm'} xin phép (số {EXCUSE_UNIT[excuseUnit].label})
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="lr-excuse"
                    type="number"
                    inputMode={excuseUnit === 'minute' ? 'numeric' : 'decimal'}
                    min={excuseUnit === 'minute' ? 1 : 0.1}
                    max={MAX_EXCUSE_MINUTES / EXCUSE_UNIT[excuseUnit].perUnit}
                    step={excuseUnit === 'minute' ? 1 : 'any'}
                    value={excuseValue}
                    onChange={(e) => setExcuseValue(e.target.value)}
                    className="w-24"
                  />
                  <div role="radiogroup" aria-label="Đơn vị" className="inline-flex h-9 rounded-md border p-0.5">
                    {(Object.keys(EXCUSE_UNIT) as ExcuseUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        role="radio"
                        aria-checked={excuseUnit === u}
                        onClick={() => changeExcuseUnit(u)}
                        className={cn(
                          'rounded px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                          excuseUnit === u ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
                        )}
                      >
                        {EXCUSE_UNIT[u].title}
                      </button>
                    ))}
                  </div>
                  <QuickPicks
                    values={EXCUSE_UNIT[excuseUnit].picks}
                    current={parseDecimal(excuseValue)}
                    unit={EXCUSE_UNIT[excuseUnit].label}
                    onPick={(n) => setExcuseValue(String(n))}
                  />
                </div>
                {/* API chỉ có quỹ của chính mình; sửa đơn của người khác thì quỹ của họ xem ở chi tiết đơn. */}
                {type === 'late_arrival' && !forOther && (
                  <div className="pt-1.5">
                    <LateQuotaCard
                      date={startDate}
                      requested={excuseMinutes}
                      editing={
                        request?.type === 'late_arrival'
                          ? { date: request.startDate, minutes: Math.round((request.hours ?? 0) * 60) }
                          : undefined
                      }
                    />
                  </div>
                )}
              </section>
            )}

            {type === 'offsite' && (
              <section className="space-y-1.5">
                <Label className="text-xs font-medium">Chi tiết công việc bên ngoài</Label>
                <ChoiceGroup
                  label="Chi tiết công việc bên ngoài"
                  value={offsiteKind}
                  onChange={setOffsiteKind}
                  columns={1}
                  options={(Object.keys(OFFSITE_LABEL) as OffsiteWorkKind[]).map((k) => ({ value: k, title: OFFSITE_LABEL[k] }))}
                />
                <p className="flex gap-1.5 rounded-md bg-emerald-50 px-2.5 py-2 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <Info className="mt-px size-3.5 shrink-0" />
                  <span>
                    {isPartTime
                      ? 'Đơn được duyệt thì số giờ trên được cộng vào bảng công, không cần check-in / check-out. Ca nào đã chấm công thì vẫn tính theo giờ chấm.'
                      : offsiteKind === 'online'
                        ? 'Đơn được duyệt thì các ca trong thời gian trên tính vào công làm online 80% lương, không vào công máy, không cần check-in / check-out.'
                        : 'Đơn được duyệt thì thời gian trên được tính công như ngày đi làm bình thường, không cần check-in / check-out.'}
                    {!isPartTime && offsite && !offsite.error && (offsite.punchBefore || offsite.punchAfter) && (
                      <>
                        {' '}
                        Các lượt chấm{' '}
                        {[
                          offsite.punchBefore && `trước ${startTime} ngày ${formatDayMonth(startDate)}`,
                          offsite.punchAfter && `sau ${endTime} ngày ${formatDayMonth(endDate)}`,
                        ]
                          .filter(Boolean)
                          .join(' và ')}{' '}
                        vẫn phải chấm như bình thường.
                      </>
                    )}
                  </span>
                </p>
              </section>
            )}

            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="lr-reason" className="text-xs font-medium">
                  Lý do xin phép
                </Label>
                <span className="text-[11px] text-muted-foreground tabular-nums">{reason.length}/1000</span>
              </div>
              <Textarea
                id="lr-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={1000}
                rows={3}
                className="resize-y"
                placeholder="Ví dụ: Đưa con đi khám"
              />
            </section>

            {PICK_APPROVER && !editing && (
              <section className="space-y-1.5">
                <Label className="text-xs font-medium">Quản lý trực tiếp (người duyệt)</Label>
                <Select value={approverId} onValueChange={setApproverId} disabled={approversLoading}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={approversLoading ? 'Đang tải…' : 'Chọn người duyệt'} />
                  </SelectTrigger>
                  <SelectContent>
                    {approvers.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                        <span className="text-muted-foreground">
                          {' '}
                          · {ROLE_LABEL[a.role]}
                          {a.departmentName ? ` · ${a.departmentName}` : ''}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </section>
            )}

            <section className="space-y-1.5">
              <Label className="block text-xs font-medium">
                Xác nhận bằng văn bản duyệt nghỉ của quản lý{' '}
                <span className="font-normal text-muted-foreground">(không bắt buộc)</span>
              </Label>
              <p className="text-xs text-muted-foreground">
                Đơn nghỉ phép viết tay hoặc ảnh chụp tin nhắn có sự đồng ý. Ảnh hoặc PDF, tối đa {MAX_ATTACHMENTS} file, mỗi
                file ≤ {MAX_ATTACHMENT_MB}MB.
              </p>
              {!forOther && (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  Nếu chưa có sự đồng ý mà nghỉ thì coi là nghỉ không phép.
                </p>
              )}
              {request && request.attachments.length > 0 && (
                <ExistingAttachments
                  requestId={request.id}
                  attachments={request.attachments}
                  removed={removedFiles}
                  onChange={setRemovedFiles}
                  disabled={saving}
                />
              )}
              <AttachmentDropzone
                files={files}
                onChange={setFiles}
                onError={(message) => message && toast.error(message)}
                disabled={saving}
                max={MAX_ATTACHMENTS - keptFiles}
              />
            </section>

            {!editing && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border bg-muted/30 p-3 text-sm">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span>Tôi đã nắm rõ quy định của công ty về việc nghỉ phép.</span>
              </label>
            )}
          </div>

          <DialogFooter className="mx-0 mb-0 px-5 py-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Huỷ
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              {editing ? 'Lưu thay đổi' : 'Gửi đơn'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
