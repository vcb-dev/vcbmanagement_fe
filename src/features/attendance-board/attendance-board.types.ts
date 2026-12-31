import type { EmploymentType, User } from '@/features/auth/auth.types'
import { daysOfMonth } from '@/features/my-timesheet/day-status'
import type { DayRecord, LeavePart } from '@/features/my-timesheet/my-timesheet.types'
import type { MonthScreenCalendar } from '@/features/work-calendar/month-screen'
import { formatDayMonth } from '@/lib/format'

/**
 * Giờ "HH:MM" theo thứ tự vào sáng, ra sáng, vào chiều, ra chiều (và vào tối, ra tối ở chi tiết ngày); null = chưa có.
 * Ô ngày của bảng (`BoardDay.times`) chỉ có 4 mốc, ca tối nằm riêng ở `BoardDay.evening`.
 */
export type DayTimes = (string | null)[]

/** Một ô ngày của bảng: số tính công cùng cách tính với chốt công tháng. */
export interface BoardDay {
  date: string
  times: DayTimes
  /** Phút muộn (lượt vào) hoặc về sớm (lượt ra) của từng lượt, cùng thứ tự với `times`; null = chưa có giờ. */
  deviations: [number | null, number | null, number | null, number | null]
  /** Lượt quản lý đã bổ sung hoặc sửa (khác giờ chấm gốc), cùng thứ tự với `times`. */
  adjustedSlots: [boolean, boolean, boolean, boolean]
  /** Ca tối (vào, ra), chỉ có khi ngày đó có giờ ca tối. */
  evening?: {
    times: [string | null, string | null]
    deviations: [number | null, number | null]
    adjustedSlots: [boolean, boolean]
  }
  lateMinutes: number
  /** Số ca đi muộn (0–3). */
  lateCount: number
  /** Số ca chỉ có một mốc (0–3); hôm nay chỉ tính ca không chấm bù được nữa. */
  missingCount: number
  /** Công máy: ca nào có chấm công (vào hoặc ra) được 0,5. Ca làm online theo đơn không tính ở đây. */
  workdays: number
  /** Quản lý đã bổ sung hoặc sửa giờ. */
  adjusted: boolean
  /**
   * Có đơn làm việc ngoài văn phòng đã duyệt: từ `from` đến `to` ("HH:mm", trống = hết ngày) được tính công, không cần chấm.
   * `slots`: 6 lượt (vào / ra sáng, chiều, tối) được đơn phủ. Máy chủ bản cũ không có.
   * `online`: cùng thứ tự, lượt được phủ thuộc đơn làm việc online. Máy chủ bản cũ không có.
   */
  offsite?: { from: string; to?: string | null; slots: boolean[]; online?: boolean[] }
  /**
   * Nghỉ phép có trừ phép năm theo đơn đã duyệt: `part` cả ngày / sáng / chiều (chiều gồm cả ca tối), `slots` 6 lượt thuộc
   * ca nghỉ phép. Ca đó chỉ tính công phép: giờ chấm (đi làm sớm hơn ngày trong đơn) vẫn hiện nhưng không tính công,
   * đi muộn, thiếu chấm. Máy chủ bản cũ không có.
   */
  leave?: { part: LeavePart; slots: boolean[] }
  /**
   * Tháng "YYYY-MM" có công của ngày này khi khác tháng đang xem (Chủ nhật làm bù tính vào tháng của ngày được bù; hoặc
   * cột Chủ nhật làm bù ở tháng khác với người không theo làm bù). Vẫn hiện giờ nhưng không cộng vào tổng của tháng.
   */
  creditMonth?: string
}

export interface BoardPerson {
  user: Pick<User, 'id' | 'email' | 'fullName' | 'isActive'>
  department: { id: string; name: string } | null
  employmentType: EmploymentType
  /** Admin, quản lý: không bắt buộc chấm công, không tính thiếu chấm / đi muộn. */
  attendanceExempt?: boolean
  /** Theo Chủ nhật làm bù (full-time ngoài Kinh doanh). Máy chủ bản cũ không gửi. */
  followsMakeups?: boolean
}

export interface BoardRow extends BoardPerson {
  /** Chỉ những ngày có dữ liệu, tăng dần. */
  days: BoardDay[]
}

export interface AttendanceBoard {
  month: string
  today: string
  /** Lịch ngày nghỉ và Chủ nhật làm bù của tháng. Máy chủ bản cũ không gửi. */
  calendar?: MonthScreenCalendar
  summary: { people: number; withData: number; missingCount: number; lateCount: number; adjustedDays: number }
  rows: BoardRow[]
}

export interface BoardDayDetail extends BoardPerson {
  date: string
  schedule: {
    morningStart: string
    morningEnd: string
    afternoonStart: string
    afternoonEnd: string
    evening?: { start: string; end: string } | null
  }
  record: DayRecord | null
  /** Vào sáng, ra sáng, vào chiều, ra chiều. */
  times: DayTimes
  /** Giờ gốc khi đã bổ sung; null = giờ đang dùng là giờ chấm gốc. */
  original: DayTimes | null
  /** Ca tối (vào, ra) và giờ gốc của nó, chỉ có khi ngày đó có giờ ca tối. */
  evening?: { times: DayTimes; original: DayTimes | null }
  /**
   * Nghỉ phép có trừ phép năm theo đơn đã duyệt (chiều gồm cả ca tối); null / không có khi không nghỉ (máy chủ bản cũ).
   * Ca nghỉ phép chỉ tính công phép: giờ chấm ở ca đó không tính công, đi muộn, thiếu chấm.
   */
  leave?: LeavePart | null
  editable: boolean
  lockedReason: string | null
}

export const SLOT_KEYS = ['morningIn', 'morningOut', 'afternoonIn', 'afternoonOut', 'eveningIn', 'eveningOut'] as const
export type SlotKey = (typeof SLOT_KEYS)[number]

/** Ca tối chỉ gửi khi bộ phận có ca tối (hoặc ngày đó có giờ ca tối); không gửi thì máy chủ giữ nguyên. */
export type AdjustInput = Record<Exclude<SlotKey, 'eveningIn' | 'eveningOut'>, string | null> &
  Partial<Record<'eveningIn' | 'eveningOut', string | null>> & { note: string }

export const SLOT_NAMES = ['Vào sáng', 'Ra sáng', 'Vào chiều', 'Ra chiều', 'Vào tối', 'Ra tối'] as const

/** Lượt cùng ca với từng lượt: vào sáng ↔ ra sáng, vào chiều ↔ ra chiều, vào tối ↔ ra tối. */
const SLOT_PARTNER = [1, 0, 3, 2, 5, 4] as const

/** Giờ của lượt `slot` (0–5, 4 và 5 là ca tối) trong một ô ngày. */
export function slotTimeOf(day: BoardDay | undefined, slot: number): string | null {
  if (!day) return null
  return slot < 4 ? (day.times[slot] ?? null) : (day.evening?.times[slot - 4] ?? null)
}

export function slotDeviationOf(day: BoardDay | undefined, slot: number): number {
  if (!day) return 0
  return (slot < 4 ? day.deviations[slot] : day.evening?.deviations[slot - 4]) ?? 0
}

/** Lượt này được đơn làm việc ngoài văn phòng phủ (không cần chấm). */
export function slotOffsiteOf(day: BoardDay | undefined, slot: number): boolean {
  return !!day?.offsite?.slots[slot]
}

/** Lượt được phủ này thuộc đơn làm việc online. */
export function slotOnlineOf(day: BoardDay | undefined, slot: number): boolean {
  return !!day?.offsite?.slots[slot] && !!day.offsite.online?.[slot]
}

/** Lượt này thuộc ca nghỉ phép (chỉ tính công phép, giờ chấm nếu có không tính công). */
export function slotLeaveOf(day: BoardDay | undefined, slot: number): boolean {
  return !!day?.leave?.slots[slot]
}

/** Chữ ngắn trong ô của lượt được đơn phủ. */
export function offsiteSlotText(day: BoardDay | undefined, slot: number): string {
  return slotOnlineOf(day, slot) ? 'Online' : 'Ngoài VP'
}

export function slotAdjustedOf(day: BoardDay | undefined, slot: number): boolean {
  if (!day) return false
  return !!(slot < 4 ? day.adjustedSlots[slot] : day.evening?.adjustedSlots[slot - 4])
}

/**
 * Bảng thêm dòng Tối cho nhân sự: bộ phận có ca tối (kể cả khi chưa ai chấm ca tối), hoặc tháng này có giờ ca tối
 * (vd đã đổi sang bộ phận không có ca tối).
 */
export function hasEvening(row: Pick<BoardRow, 'days' | 'department'>, eveningDepartments?: ReadonlySet<string>): boolean {
  return (!!row.department && !!eveningDepartments?.has(row.department.id)) || row.days.some((d) => !!d.evening)
}

/**
 * Lượt bị thiếu (6 lượt): ca có một mốc mà mốc còn lại trống. Chỉ xét ngày có thiếu chấm theo server, nên ngày vào
 * sáng, ra chiều không chấm trưa không bị tô. Hôm nay (cùng luật với server) lượt ra còn trống chỉ bị tô khi đã chấm
 * ca sau, vì lúc đó không chấm bù được nữa; ca đang làm dở không bị tô.
 */
export function missingSlots(day: BoardDay, today: string): boolean[] {
  if (!day.missingCount) return SLOT_PARTNER.map(() => false)
  const live = day.date === today
  return SLOT_PARTNER.map((partner, i) => {
    if (slotTimeOf(day, i) !== null || slotTimeOf(day, partner) === null || slotOffsiteOf(day, i) || slotLeaveOf(day, i)) return false
    if (!live || i % 2 === 0) return true
    return SLOT_PARTNER.some((_, later) => later > i && slotTimeOf(day, later) !== null)
  })
}

const SHIFT_NAMES = ['sáng', 'chiều', 'tối']

/**
 * Lỗi thứ tự giờ "HH:MM" (vào < ra trong từng ca, ca sau từ giờ cuối của ca trước trở đi, bỏ qua mốc trống),
 * null nếu hợp lệ. Nhận 4 mốc (sáng, chiều) hoặc 6 mốc (thêm ca tối). Cùng luật với backend.
 */
export function slotOrderError(times: DayTimes): string | null {
  const shifts = SHIFT_NAMES.slice(0, Math.ceil(times.length / 2)).map((name, i) => ({
    name,
    in: times[i * 2] ?? null,
    out: times[i * 2 + 1] ?? null,
  }))
  for (const s of shifts) {
    if (s.in && s.out && s.in >= s.out) return `Giờ ra ca ${s.name} phải sau giờ vào ca ${s.name}`
  }
  let previous: { name: string; last: string } | null = null
  for (const s of shifts) {
    const marks = [s.in, s.out].filter((t): t is string => !!t)
    if (!marks.length) continue
    const first = marks[0]
    if (previous && previous.last > first) return `Giờ của ca ${s.name} phải từ giờ cuối của ca ${previous.name} trở đi`
    previous = { name: s.name, last: marks[marks.length - 1] }
  }
  return null
}

/** Tuần từ thứ Hai đến Chủ nhật, cắt theo tháng. */
export interface WeekRange {
  index: number
  days: string[]
}

/**
 * Các tuần của tháng. `extra`: ngày ở tháng khác vẫn hiện ở tháng này (Chủ nhật làm bù có công tính vào tháng này): ngày
 * trước tháng gộp vào tuần đầu, ngày sau tháng gộp vào tuần cuối, để số thứ tự tuần không đổi.
 */
export function weeksOfMonth(month: string, extra: readonly string[] = []): WeekRange[] {
  const weeks: WeekRange[] = []
  for (const ymd of daysOfMonth(month)) {
    const monday = new Date(`${ymd}T00:00:00Z`).getUTCDay() === 1
    if (weeks.length === 0 || monday) weeks.push({ index: weeks.length, days: [] })
    weeks[weeks.length - 1].days.push(ymd)
  }
  const outside = [...new Set(extra)].filter((d) => !d.startsWith(`${month}-`)).sort()
  weeks[0].days.unshift(...outside.filter((d) => d < month))
  weeks[weeks.length - 1].days.push(...outside.filter((d) => d > month))
  return weeks
}

/** Giá trị "Cả tháng" của bộ chọn khoảng ngày. Radix Select không nhận giá trị rỗng. */
export const WHOLE_MONTH = 'all'

/** Tuần đang chứa hôm nay nếu là tháng hiện tại, không thì tuần đầu. */
export function defaultRange(month: string, today: string): string {
  const week = weeksOfMonth(month).find((w) => w.days.includes(today))
  return String(week?.index ?? 0)
}

/** Các ngày của khoảng đang chọn: một tuần, hoặc cả tháng (gồm cả ngày ở tháng khác của `weeks`). */
export function rangeDays(_month: string, weeks: WeekRange[], range: string): string[] {
  return range === WHOLE_MONTH ? weeks.flatMap((w) => w.days) : (weeks[Number(range)]?.days ?? weeks[0].days)
}

/** "04 – 10/05", tuần một ngày thì "04/05", tuần có ngày tháng khác thì "27/12 – 03/01". */
export function rangeLabel(days: string[]): string {
  const first = days[0]
  const last = days[days.length - 1]
  if (first === last) return formatDayMonth(first)
  return first.slice(0, 7) === last.slice(0, 7) ? `${first.slice(8)} – ${formatDayMonth(last)}` : `${formatDayMonth(first)} – ${formatDayMonth(last)}`
}

export interface DayTotals {
  workdays: number
  lateCount: number
  missingCount: number
  adjusted: number
}

/** Cộng các ngày; ngày có công tính vào tháng khác (`creditMonth`) không cộng. */
export function totalsOf(days: readonly (BoardDay | undefined)[]): DayTotals {
  const totals: DayTotals = { workdays: 0, lateCount: 0, missingCount: 0, adjusted: 0 }
  for (const d of days) {
    if (!d || d.creditMonth) continue
    totals.workdays += d.workdays
    totals.lateCount += d.lateCount
    totals.missingCount += d.missingCount
    totals.adjusted += Number(d.adjusted)
  }
  totals.workdays = Math.round(totals.workdays * 100) / 100
  return totals
}

/** Tra ngày của một dòng theo "YYYY-MM-DD". */
export function dayIndex(row: BoardRow): Map<string, BoardDay> {
  return new Map(row.days.map((d) => [d.date, d]))
}
