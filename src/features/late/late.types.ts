import type { EmploymentType } from '@/features/auth/auth.types'
import type { MonthScreenCalendar } from '@/features/work-calendar/month-screen'

export type LateShift = 'morning' | 'afternoon' | 'evening'

/** Một lần đi muộn: mỗi ca vào sau giờ vào ca là một lần, một ngày có thể có nhiều lần (sáng, chiều, tối). */
export interface LateEvent {
  date: string
  shift: LateShift
  /** Phút muộn còn tính, đã trừ phần được miễn của đơn xin đi muộn đã duyệt. */
  minutes: number
  /** Phút được miễn nhờ đơn xin đi muộn đã duyệt, trừ vào quỹ có phép của tháng (0 khi không có đơn hoặc quỹ đã hết). */
  excusedMinutes: number
  /** Ca này có đơn xin đi muộn đã duyệt, kể cả khi quỹ tháng đã hết. */
  excused: boolean
  /**
   * Tháng "YYYY-MM" có công của ngày này khi khác tháng đang xem (Chủ nhật làm bù tính vào tháng của ngày được bù):
   * chỉ hiện, không cộng vào số liệu của tháng. Máy chủ bản cũ không gửi.
   */
  creditMonth?: string
}

export interface LateReportRow {
  user: { id: string; email: string; fullName: string | null; isActive: boolean }
  department: { id: string; name: string } | null
  employmentType: EmploymentType
  /** Theo Chủ nhật làm bù (full-time ngoài Kinh doanh). Máy chủ bản cũ không gửi. */
  followsMakeups?: boolean
  lateCount: number
  lateMinutes: number
  /** Phút đi muộn có phép đã dùng trong tháng, trên tổng `excuseQuota`. */
  excusedMinutes: number
  excuseQuota: number
  /** Các lần đi muộn trong tháng (gồm cả lần có `creditMonth`, chỉ để hiện), tăng dần theo ngày. */
  events: LateEvent[]
}

export interface LateReport {
  month: string
  /** Lịch ngày nghỉ và Chủ nhật làm bù của tháng. Máy chủ bản cũ không gửi. */
  calendar?: MonthScreenCalendar
  summary: { totalPeople: number; latePeople: number; lateCount: number; lateMinutes: number }
  rows: LateReportRow[]
}

/** Các dòng của mỗi nhân sự trên bảng (ca tối chỉ hiện với người có đi muộn ca tối, xem `shiftsOfRow`). */
export const LATE_SHIFTS = [
  { key: 'morning', label: 'Sáng' },
  { key: 'afternoon', label: 'Chiều' },
  { key: 'evening', label: 'Tối' },
] as const satisfies readonly { key: LateShift; label: string }[]

export const SHIFT_LABEL: Record<LateShift, string> = {
  morning: 'Ca sáng',
  afternoon: 'Ca chiều',
  evening: 'Ca tối',
}

/**
 * Dòng của một nhân sự: luôn có sáng, chiều; thêm tối khi bộ phận có ca tối (`eveningDepartments`) hoặc tháng đó có lần
 * đi muộn ca tối.
 */
export function shiftsOfRow(
  row: Pick<LateReportRow, 'events' | 'department'>,
  eveningDepartments?: ReadonlySet<string>,
): (typeof LATE_SHIFTS)[number][] {
  const evening =
    (!!row.department && !!eveningDepartments?.has(row.department.id)) || row.events.some((e) => e.shift === 'evening')
  return LATE_SHIFTS.filter((s) => s.key !== 'evening' || evening)
}

export interface LateTotal {
  count: number
  minutes: number
}

/**
 * Số lần và tổng phút đi muộn, chỉ tính các ngày trong `days` và ca `shift` khi có truyền. Lần có công tính vào tháng
 * khác (`creditMonth`) không cộng.
 */
export function lateTotal(events: readonly LateEvent[], days?: ReadonlySet<string>, shift?: LateShift): LateTotal {
  const total: LateTotal = { count: 0, minutes: 0 }
  for (const e of events) {
    if (e.creditMonth || (shift && e.shift !== shift) || (days && !days.has(e.date))) continue
    total.count += 1
    total.minutes += e.minutes
  }
  return total
}

/** Ngày có lần đi muộn mà công tính vào tháng khác → tháng đó, để làm mờ ô trên bảng. */
export function otherMonthDays(events: readonly LateEvent[]): Map<string, string> {
  return new Map(events.flatMap((e) => (e.creditMonth ? [[e.date, e.creditMonth] as const] : [])))
}

/** Phút muộn theo ngày của từng ca, để tra ô trên bảng. */
export function lateByShift(events: readonly LateEvent[]): Record<LateShift, Map<string, number>> {
  const index = { morning: new Map<string, number>(), afternoon: new Map<string, number>(), evening: new Map<string, number>() }
  for (const e of events) index[e.shift].set(e.date, e.minutes)
  return index
}
