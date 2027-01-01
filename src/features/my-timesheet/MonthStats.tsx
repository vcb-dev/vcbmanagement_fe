import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { useAttendanceMonth } from '@/features/attendance/use-attendance'
import { formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { LedgerFilter } from './day-ledger'
import type { FullTimeSummary, LeaveSummary, MyTimesheet } from './my-timesheet.types'

const num = (value: number, digits = 2) => value.toLocaleString('vi-VN', { maximumFractionDigits: digits })

/** Số chỉ có màu khi cần chú ý; số 0 lùi xuống màu phụ. */
const TONE = {
  default: 'text-foreground',
  muted: 'text-muted-foreground',
  warn: 'text-amber-700 dark:text-amber-400',
  bad: 'text-rose-700 dark:text-rose-400',
} as const
type Tone = keyof typeof TONE

/** Màn rộng: tới 6 ô thì một hàng, nhiều hơn thì hai hàng. */
const WIDE_COLS: Record<number, string> = {
  3: '@2xl:grid-cols-3',
  4: '@2xl:grid-cols-4',
  5: '@2xl:grid-cols-5',
  6: '@2xl:grid-cols-6',
}

/**
 * Lưới cho `n` ô: điện thoại 3 cột (4 ô thì 2 cột), màn rộng một hàng tới 6 ô, nhiều hơn thì hai hàng.
 * Ô cuối của hàng thiếu giãn hết phần còn lại, để không có ô trống.
 */
function gridLayout(n: number): { grid: string; last: string } {
  const narrow = n === 4 ? 2 : 3
  const wide = n <= 6 ? n : Math.ceil(n / 2)
  const narrowRest = n % narrow
  const wideRest = n % wide
  const narrowSpan = narrowRest === 1 ? (narrow === 3 ? 'col-span-3' : 'col-span-2') : narrowRest === 2 ? 'col-span-2' : ''
  // Màn rộng hai hàng thì hàng sau chỉ thiếu một ô (ceil(n / 2) cột).
  const wideSpan = wideRest ? '@2xl:col-span-2' : narrowSpan ? '@2xl:col-span-1' : ''
  return { grid: cn(narrow === 2 ? 'grid-cols-2' : 'grid-cols-3', WIDE_COLS[wide]), last: cn(narrowSpan, wideSpan) }
}

interface StatDef {
  key: string
  label: string
  /** Nhãn ngắn cho điện thoại (ô hẹp), thiếu thì dùng `label`. */
  shortLabel?: string
  value: ReactNode
  unit?: string
  /** Phần phụ nhỏ ngay sau đơn vị, ví dụ tổng phút đi muộn. */
  extra?: string
  tone?: Tone
  loading?: boolean
  /** Dòng nhỏ dưới số, chỉ dùng khi thật cần (tăng ca Chủ nhật đang chờ đủ công chuẩn). */
  note?: ReactNode
  /** Bấm để lọc lịch. */
  onClick?: () => void
  /** Bấm để mở chi tiết. */
  detail?: ReactNode
  /** Chú thích khi rê chuột, và nhãn đọc màn hình cho ô bấm được. */
  hint?: string
}

const CELL = 'flex min-w-0 flex-col items-start border-r border-b border-foreground/10 px-3.5 py-3 text-left @2xl:px-4'
const CLICKABLE =
  'cursor-pointer outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'

function StatBody({ stat }: { stat: StatDef }) {
  return (
    <>
      <span className="max-w-full truncate text-xs text-muted-foreground">
        {stat.shortLabel ? (
          <>
            <span className="@2xl:hidden">{stat.shortLabel}</span>
            <span className="hidden @2xl:inline">{stat.label}</span>
          </>
        ) : (
          stat.label
        )}
      </span>
      {stat.loading ? (
        <Skeleton className="mt-1.5 h-6 w-14" />
      ) : (
        <span className="mt-0.5 flex max-w-full flex-wrap items-baseline gap-x-1 tabular-nums">
          <span className={cn('text-xl leading-7 font-semibold tracking-tight', TONE[stat.tone ?? 'default'])}>{stat.value}</span>
          {stat.unit && <span className="text-sm text-muted-foreground">{stat.unit}</span>}
          {stat.extra && <span className="text-xs whitespace-nowrap text-muted-foreground">{stat.extra}</span>}
          {stat.detail && <ChevronDown className="size-3.5 self-center text-muted-foreground" aria-hidden />}
        </span>
      )}
      {!stat.loading && stat.note}
    </>
  )
}

function StatCell({ stat, className }: { stat: StatDef; className?: string }) {
  if (stat.detail && !stat.loading) {
    return (
      <Popover>
        <PopoverTrigger className={cn(CELL, CLICKABLE, 'data-[state=open]:bg-muted/60', className)} aria-label={stat.hint}>
          <StatBody stat={stat} />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-3 text-sm">
          {stat.detail}
        </PopoverContent>
      </Popover>
    )
  }
  if (stat.onClick && !stat.loading) {
    return (
      <button type="button" onClick={stat.onClick} title={stat.hint} aria-label={stat.hint} className={cn(CELL, CLICKABLE, className)}>
        <StatBody stat={stat} />
      </button>
    )
  }
  return (
    <div className={cn(CELL, className)} title={stat.hint}>
      <StatBody stat={stat} />
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  )
}

function LeaveDetail({ leave }: { leave: LeaveSummary }) {
  return (
    <>
      <p className="font-medium">Phép năm {leave.year}</p>
      <dl className="mt-2 space-y-1.5">
        <Row label="Cả năm" value={num(leave.entitledDays)} />
        <Row label="Có đến nay" value={num(leave.accruedDays)} />
        <Row label="Đã nghỉ" value={num(leave.usedDays)} />
        <Row label="Còn lại" value={num(leave.remainingDays)} />
      </dl>
      {leave.months.length > 0 && (
        <p className="mt-2 border-t pt-2 text-xs text-muted-foreground tabular-nums">
          Đã nghỉ {leave.months.map((m) => `T${m.month}: ${num(m.usedDays)}`).join(' · ')}
        </p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">Mỗi tháng được cộng 1 ngày, tính từ tháng bắt đầu tính phép.</p>
    </>
  )
}

/** Tăng ca Chủ nhật (công) của Kinh doanh: số đang có và vì sao chưa có. */
function sundayState(summary: FullTimeSummary, monthEnded: boolean) {
  const status = summary.sundayOvertime!
  const credited = summary.sundayOvertimeWorkdays
  // Kinh doanh xét đủ công chuẩn theo công đi làm (công máy + online), không tính phép và ngày lễ. Máy chủ bản cũ so tổng công.
  const progress =
    status.workedWorkdays !== undefined && status.standardWorkdays !== undefined
      ? `công đi làm ${num(status.workedWorkdays)}/${num(status.standardWorkdays)}, không tính phép, ngày lễ`
      : `tổng công ${num(summary.totalWorkdays)}/${num(summary.standardWorkdays)}`
  if (status.shifts === 0 && credited === 0) {
    return { value: 0, pending: false, detail: monthEnded ? 'Tháng này không làm Chủ nhật.' : 'Tháng này chưa làm Chủ nhật.' }
  }
  if (status.reachedStandard || credited > 0) {
    return { value: credited || status.potentialWorkdays, pending: false, detail: `${status.shifts} ca vào Chủ nhật, đã đủ công chuẩn.` }
  }
  if (monthEnded) {
    return { value: 0, pending: false, detail: `Không đủ công chuẩn (${progress}) nên ${status.shifts} ca Chủ nhật không được tính.` }
  }
  return { value: status.potentialWorkdays, pending: true, detail: `${status.shifts} ca vào Chủ nhật, đang ${progress}.` }
}

/**
 * Số liệu tháng ở đầu Công của tôi: một dải ô số, nhãn nhỏ ở trên, số to ở dưới, không chữ giải thích.
 * Toàn thời gian: các mục của Chốt công tháng, cùng số với bản chốt (`/timesheets/me`). Công máy, đi muộn, không in/out và
 * phép năm còn luôn hiện; tổng công, làm online 80% lương, ngày lễ, phép, tăng ca, tăng ca Chủ nhật, xin phép chỉ hiện
 * khi khác 0. Part-time: ngày công, giờ làm, đi muộn, không in/out.
 * Đi muộn / không in/out / tăng ca bấm để lọc lịch; phép năm và tăng ca Chủ nhật bấm để xem chi tiết.
 */
export function MonthStats({
  month,
  data,
  layout,
  monthEnded,
  attentionDays,
  onShowDays,
}: {
  month: string
  /** Công của tháng đang xem; null khi đang tải. */
  data: MyTimesheet | null
  /** Bản gần nhất đã có (có thể của tháng trước), để giữ bố cục ổn định trong lúc tải. */
  layout: MyTimesheet | undefined
  monthEnded: boolean
  /** Số ngày cần chú ý trên lịch (đi muộn, về sớm, thiếu chấm). */
  attentionDays: number
  onShowDays: (filter: LedgerFilter) => void
}) {
  const attendance = useAttendanceMonth(month)
  const summary = attendance.data?.summary
  const attendanceLoading = attendance.isPending
  const sheetLoading = !data

  const isPartTime = layout?.profile.employmentType === 'part_time'
  const source = data ?? layout

  // Toàn thời gian lấy đi muộn từ bản chốt (đã trừ phần được miễn nhờ đơn xin đi muộn), như Chốt công tháng.
  const lateCount = (isPartTime ? summary?.lateCount : data?.attendance.lateCount) ?? 0
  const lateMinutes = (isPartTime ? summary?.totalLateMinutes : data?.attendance.lateMinutes) ?? 0
  const missing = data?.attendance.missingPunchCount ?? 0
  const showAttention = attentionDays > 0 ? () => onShowDays('attention') : undefined

  const late: StatDef = {
    key: 'late',
    label: 'Đi muộn',
    value: lateCount,
    unit: 'lần',
    extra: lateMinutes > 0 ? formatDuration(lateMinutes) : undefined,
    tone: lateCount > 0 ? 'warn' : 'muted',
    loading: isPartTime ? attendanceLoading : sheetLoading,
    onClick: lateCount > 0 ? showAttention : undefined,
    hint: lateCount > 0 ? 'Xem các ngày cần chú ý trên lịch' : undefined,
  }
  const missingStat: StatDef = {
    key: 'missing',
    label: 'Không in/out',
    value: missing,
    unit: 'lần',
    tone: missing > 0 ? 'bad' : 'muted',
    loading: sheetLoading,
    onClick: missing > 0 ? showAttention : undefined,
    hint: missing > 0 ? 'Quên check-in hoặc check-out, xem các ngày cần chú ý trên lịch' : 'Quên check-in hoặc check-out',
  }

  const stats: StatDef[] = []

  if (isPartTime) {
    // Theo bảng công part-time: gồm cả ngày chỉ có giờ online hay giờ theo đơn ngoài văn phòng, không có lượt chấm.
    const workDays = data?.attendance.workDays ?? 0
    stats.push({ key: 'workdays', label: 'Ngày công', value: workDays, unit: 'ngày', tone: workDays > 0 ? 'default' : 'muted', loading: sheetLoading })
    if (data?.partTime || sheetLoading) {
      const hours = data?.partTime?.totalHours ?? 0
      stats.push({ key: 'hours', label: 'Giờ làm', value: num(hours), unit: 'giờ', tone: hours > 0 ? 'default' : 'muted', loading: sheetLoading })
    }
    stats.push(late, missingStat)
  } else {
    const fullTime = data?.fullTime
    /** Có hiện mục tuỳ chọn không: theo số đang xem, lúc tải thì theo bản trước để bố cục không nhảy. */
    const nonZero = (pick: (s: FullTimeSummary) => number) => !!source?.fullTime && pick(source.fullTime) !== 0
    /** Ô số công (đơn vị công). */
    const workdays = (key: string, label: string, pick: (s: FullTimeSummary) => number, hint: string, shortLabel?: string): StatDef => {
      const value = fullTime ? pick(fullTime) : 0
      return { key, label, shortLabel, value: num(value), unit: 'công', tone: value !== 0 ? 'default' : 'muted', loading: sheetLoading, hint }
    }

    if (nonZero((s) => s.totalWorkdays)) {
      const standard = source?.fullTime?.standardWorkdays
      stats.push({
        key: 'total',
        label: 'Tổng công',
        value: num(fullTime?.totalWorkdays ?? 0),
        unit: standard === undefined ? 'công' : `/ ${num(standard)} công`,
        loading: sheetLoading,
        hint:
          `Tổng công / ${standard ?? '…'} công chuẩn. Tổng công = công máy + làm online 80% lương + ngày lễ + phép; tăng ca, xin phép không cộng vào` +
          (source?.fullTime?.sundayOvertime?.applies ? '. Kinh doanh: công chuẩn = số ngày trong tháng − 4 − ngày lễ' : ''),
      })
    }
    stats.push(workdays('machine', 'Công máy', (s) => s.machineWorkdays, 'Theo chấm công: ca có giờ vào hoặc giờ ra được 0,5 công'))
    if (nonZero((s) => s.onlineWorkdays)) {
      stats.push(
        workdays('online', 'Làm online 80% lương', (s) => s.onlineWorkdays, 'Làm online hưởng 80% lương: ca làm online theo đơn đã duyệt, quản lý có thể điều chỉnh', 'Online 80%'),
      )
    }
    if (nonZero((s) => s.holidayWorkdays)) {
      stats.push(workdays('holiday', 'Ngày lễ', (s) => s.holidayWorkdays, '1 công mỗi ngày lễ chính theo lịch công ty, quản lý có thể điều chỉnh'))
    }
    if (nonZero((s) => s.leaveWorkdays)) {
      stats.push(workdays('leaveDays', 'Phép', (s) => s.leaveWorkdays, 'Công phép của tháng, trừ vào phép năm'))
    }

    if (nonZero((s) => s.overtimeWorkdays)) {
      const overtime = fullTime?.overtimeWorkdays ?? 0
      const overtimeDays = fullTime?.overtimeDays.length ?? 0
      stats.push({
        key: 'overtime',
        label: 'Tăng ca',
        value: num(overtime, 3),
        unit: 'giờ',
        tone: overtime > 0 ? 'default' : 'muted',
        loading: sheetLoading,
        onClick: overtimeDays > 0 ? () => onShowDays('overtime') : undefined,
        hint: overtimeDays > 0 ? `Xem ${overtimeDays} ngày tăng ca trên lịch (chỉ tính tăng ca đã duyệt)` : 'Chỉ tính tăng ca đã được duyệt',
      })
    }

    // Tăng ca Chủ nhật chỉ có ở Kinh doanh (`applies`): hiện khi đã có công, hoặc đang chờ đủ công chuẩn để được tính.
    const sundayOf = (s: FullTimeSummary | null | undefined) => (s?.sundayOvertime?.applies ? sundayState(s, monthEnded) : null)
    if ((sundayOf(source?.fullTime)?.value ?? 0) > 0) {
      const sunday = sundayOf(fullTime)
      stats.push({
        key: 'sunday',
        label: 'Tăng ca CN',
        value: num(sunday?.value ?? 0),
        unit: 'công',
        tone: !sunday || sunday.value === 0 || sunday.pending ? 'muted' : 'default',
        loading: sheetLoading || !sunday,
        note: sunday?.pending ? <span className="mt-0.5 text-[11px] leading-4 text-amber-700 dark:text-amber-400">Chờ đủ công chuẩn</span> : undefined,
        detail: sunday ? (
          <>
            <p className="font-medium">Tăng ca Chủ nhật</p>
            <p className="mt-1 text-muted-foreground">{sunday.detail}</p>
            <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
              Mỗi ca làm vào Chủ nhật được 0,25 công, tính khi công đi làm đủ công chuẩn (số ngày trong tháng − 4 − ngày lễ; nghỉ
              phép cũng là ngày nghỉ). Không cộng vào tổng công.
            </p>
          </>
        ) : undefined,
        hint: 'Tăng ca Chủ nhật: xem chi tiết',
      })
    }

    if (nonZero((s) => s.excusedWorkdays)) {
      stats.push(workdays('excused', 'Xin phép', (s) => s.excusedWorkdays, 'Xin muộn / về sớm / ra ngoài, không cộng vào tổng công'))
    }

    const leave = data?.leave ?? null
    stats.push(late, missingStat, {
      key: 'leave',
      label: 'Phép năm còn',
      value: leave ? num(leave.remainingDays) : '—',
      unit: leave ? 'ngày' : undefined,
      tone: !leave || leave.remainingDays === 0 ? 'muted' : leave.remainingDays < 0 ? 'bad' : 'default',
      loading: sheetLoading,
      detail: leave ? <LeaveDetail leave={leave} /> : undefined,
      hint: leave ? `Phép năm ${leave.year}: xem chi tiết` : `Chưa có phép năm ${month.slice(0, 4)}`,
    })
  }

  const { grid, last } = gridLayout(stats.length)
  return (
    <section aria-label="Số liệu tháng" className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/20">
      {/* -mr-px -mb-px: giấu vạch phải của cột cuối và vạch dưới của hàng cuối dưới mép khung. */}
      <div className={cn('-mr-px -mb-px grid', grid)}>
        {stats.map((stat, i) => (
          <StatCell key={stat.key} stat={stat} className={i === stats.length - 1 ? last : undefined} />
        ))}
      </div>
    </section>
  )
}
