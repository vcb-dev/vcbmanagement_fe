import { CalendarOff, Clock4, LogOut, MapPin, type LucideIcon } from 'lucide-react'
import { formatDate, formatDayMonth } from '@/lib/format'
import type {
  LeaveRequest,
  LeaveRequestRoute,
  LeaveRequestStatus,
  LeaveRequestType,
  OffsiteWorkKind,
  RequestShift,
} from './leave-requests.types'

/**
 * Mỗi người mỗi tháng có bấy nhiêu phút đi muộn có phép (cùng số với BE). Đơn đi muộn được duyệt trừ phút muộn
 * vào quỹ này theo thứ tự ngày; hết quỹ thì đi muộn có đơn vẫn tính như bình thường.
 */
export const LATE_EXCUSE_MINUTES = 60

export const MAX_ATTACHMENTS = 3
export const MAX_ATTACHMENT_MB = 5

export const TYPE_META: Record<LeaveRequestType, { label: string; hint: string; icon: LucideIcon; tone: string }> = {
  leave: {
    label: 'Nghỉ phép',
    hint: 'Nghỉ một hoặc nhiều ngày',
    icon: CalendarOff,
    tone: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  },
  late_arrival: {
    label: 'Đi muộn',
    hint: `Trừ vào ${LATE_EXCUSE_MINUTES} phút đi muộn có phép mỗi tháng`,
    icon: Clock4,
    tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  early_leave: {
    label: 'Về sớm',
    hint: 'Được duyệt thì trừ đúng số phút xin',
    icon: LogOut,
    tone: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  },
  offsite: {
    label: 'Làm việc ngoài văn phòng',
    hint: 'Cửa hàng, online hoặc bên ngoài',
    icon: MapPin,
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
}

export const TYPE_ORDER: LeaveRequestType[] = ['leave', 'late_arrival', 'early_leave', 'offsite']

export const STATUS_LABEL: Record<LeaveRequestStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  cancelled: 'Đã rút',
}

export const STATUS_STYLE: Record<LeaveRequestStatus, string> = {
  pending: 'border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300',
  approved:
    'border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300',
  rejected: 'border-rose-200 bg-rose-100 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300',
  cancelled: 'border-border bg-muted text-muted-foreground',
}

/** Thứ tự khoá cũng là thứ tự lựa chọn trên form. */
export const OFFSITE_LABEL: Record<OffsiteWorkKind, string> = {
  store: 'Làm tại cửa hàng',
  online_full: 'Làm việc online (hưởng 100% lương)',
  online: 'Làm việc online (hưởng 80% lương cơ bản)',
  outside: 'Làm việc bên ngoài',
}

export const SHIFT_LABEL: Record<RequestShift, string> = {
  morning: 'Ca sáng',
  afternoon: 'Ca chiều',
  evening: 'Ca tối',
}

/** 1.5 → "1,5" */
export function formatNumber(n: number): string {
  return String(n).replace('.', ',')
}

/** Số giờ xin phép của đơn đi muộn / về sớm → "45 phút", "1 giờ", "1 giờ 30 phút". */
export function excuseDurationLabel(hours: number): string {
  const total = Math.round(hours * 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  if (!h) return `${m} phút`
  return m ? `${h} giờ ${m} phút` : `${h} giờ`
}

/** Phần "bao lâu" của đơn: "1,5 ngày · trừ phép năm", "30 phút · ca sáng", "Làm tại cửa hàng". */
export function durationLabel(r: Pick<LeaveRequest, 'type' | 'leaveDays' | 'deductAnnualLeave' | 'hours' | 'offsiteKind' | 'startShift'>): string {
  switch (r.type) {
    case 'leave':
      return `${formatNumber(r.leaveDays ?? 0)} ngày · ${r.deductAnnualLeave ? 'trừ phép năm' : 'không lương'}`
    case 'late_arrival':
    case 'early_leave':
      return `${excuseDurationLabel(r.hours ?? 0)} · ${SHIFT_LABEL[r.startShift].toLowerCase()}`
    case 'offsite':
      return r.offsiteKind ? OFFSITE_LABEL[r.offsiteKind] : ''
  }
}

/** Đơn ngoài văn phòng của part-time chỉ được tính giờ khi có giờ kết thúc; đơn gửi trước khi form có ô này thì thiếu. */
export function lacksOffsiteEnd(r: Pick<LeaveRequest, 'type' | 'status' | 'endTime' | 'user'>): boolean {
  return (
    r.type === 'offsite' &&
    r.user.employmentType === 'part_time' &&
    r.endTime === null &&
    (r.status === 'pending' || r.status === 'approved')
  )
}

/** Part-time làm online thì giờ vào cột Online, còn lại vào cột Offline. */
export const isOnlineKind = (kind: OffsiteWorkKind | null) => kind === 'online' || kind === 'online_full'

/** Người nhận đơn là ai với người gửi, ghi sau tên. */
export const ROUTE_ROLE_LABEL: Partial<Record<LeaveRequestRoute, string>> = {
  leader: 'trưởng nhóm phụ trách',
  direct_manager: 'quản lý trực tiếp',
}

/** Đơn gửi cho ai duyệt; null với đơn cũ (gửi trước khi chia theo team). */
export function routeLabel(r: Pick<LeaveRequest, 'routedTo' | 'approvers'>): string | null {
  if (r.approvers.length) return r.approvers.map((a) => a.name).join(', ')
  return r.routedTo === 'manager' ? 'Quản lý / HR' : null
}

/**
 * Lúc bắt đầu "08:00 · 17/11/2026"; đơn có lúc kết thúc (ngoài văn phòng) thì "08:00 – 15:00 · 17/11/2026" hoặc
 * "08:00 17/11 – 15:00 19/11/2026".
 */
export function periodLabel(r: Pick<LeaveRequest, 'startDate' | 'startTime' | 'endDate' | 'endTime'>): string {
  if (!r.endDate || !r.endTime) return `${r.startTime} · ${formatDate(r.startDate)}`
  if (r.endDate === r.startDate) return `${r.startTime} – ${r.endTime} · ${formatDate(r.startDate)}`
  const start = r.startDate.slice(0, 4) === r.endDate.slice(0, 4) ? formatDayMonth(r.startDate) : formatDate(r.startDate)
  return `${r.startTime} ${start} – ${r.endTime} ${formatDate(r.endDate)}`
}

/** "Tháng 11/2026: 1,5 ngày" */
export function allocationLabel(a: { year: number; month: number; days: number }): string {
  return `Tháng ${a.month}/${a.year}: ${formatNumber(a.days)} ngày`
}

export function fileSizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}
