import type { AttendanceRecord, ShiftRecord } from '@/features/attendance/attendance.types'

export type DayKind = 'full' | 'morning' | 'afternoon' | 'evening' | 'missing' | 'none'

export const DAY_KIND_LABEL: Record<DayKind, string> = {
  full: 'Cả ngày',
  morning: 'Buổi sáng',
  afternoon: 'Buổi chiều',
  evening: 'Buổi tối',
  missing: 'Thiếu mốc',
  none: 'Không có ca',
}

export const DAY_KIND_STYLE: Record<DayKind, string> = {
  full: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  morning: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  afternoon: 'bg-violet-500/10 text-violet-700 dark:text-violet-400',
  evening: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  missing: 'bg-rose-500/10 text-rose-700 dark:text-rose-400',
  none: 'bg-muted/40 text-muted-foreground',
}

/** Vào sáng và ra chiều nhưng không chấm trưa: vẫn là một ngày đủ, giống cách BE tính công. */
export function isWholeDayWithoutLunch(r: AttendanceRecord): boolean {
  return !!r.morning.inAt && !!r.afternoon.outAt && !r.morning.outAt && !r.afternoon.inAt
}

type ShiftKey = 'morning' | 'afternoon' | 'evening'
const SHIFT_ORDER: readonly ShiftKey[] = ['morning', 'afternoon', 'evening']

const shiftOf = (record: AttendanceRecord, key: ShiftKey): ShiftRecord | null =>
  key === 'evening' ? (record.evening ?? null) : record[key]

/**
 * Ca chỉ có một trong hai mốc (cùng luật với BE `missingPunchCount`). Hôm nay (`live`) chỉ tính ca không chấm bù
 * được nữa: có giờ ra mà không có giờ vào, hoặc có giờ vào mà đã chấm ca sau (vd đã vào ca chiều mà chưa ra ca sáng).
 * Ca đang làm dở chưa tính là thiếu.
 */
export function isShiftMissing(key: ShiftKey, record: AttendanceRecord, live: boolean): boolean {
  const shift = shiftOf(record, key)
  if (!shift || isWholeDayWithoutLunch(record) || !shift.inAt === !shift.outAt) return false
  if (!live || !shift.inAt) return true
  return SHIFT_ORDER.slice(SHIFT_ORDER.indexOf(key) + 1).some((k) => {
    const later = shiftOf(record, k)
    return !!(later?.inAt || later?.outAt)
  })
}

export function dayKind(record: AttendanceRecord | undefined, live: boolean): DayKind {
  if (!record) return 'none'
  if (isWholeDayWithoutLunch(record)) return 'full'
  const evening = record.evening ?? null
  if (
    isShiftMissing('morning', record, live) ||
    isShiftMissing('afternoon', record, live) ||
    isShiftMissing('evening', record, live)
  ) {
    return 'missing'
  }
  const morning = !!(record.morning.inAt || record.morning.outAt)
  const afternoon = !!(record.afternoon.inAt || record.afternoon.outAt)
  const night = !!(evening?.inAt || evening?.outAt)
  // Bộ phận có ca tối làm 2 trong 3 ca: đủ 2 ca là đủ ngày, một ca là nửa ngày.
  if (Number(morning) + Number(afternoon) + Number(night) >= 2) return 'full'
  if (morning) return 'morning'
  if (afternoon) return 'afternoon'
  return night ? 'evening' : 'none'
}

/** Các ngày "YYYY-MM-DD" trong tháng. */
export function daysOfMonth(month: string): string[] {
  const [year, m] = month.split('-').map(Number)
  const count = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
}

/** Số ô trống đầu lịch khi tuần bắt đầu từ thứ Hai. */
export function leadingBlanks(month: string): number {
  const [year, m] = month.split('-').map(Number)
  return (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7
}
