import { formatDate, formatDayMonth, formatMonth, weekdayShort } from '@/lib/format'

/**
 * Lịch của tháng gửi kèm các màn theo tháng (Bảng chấm công, Đi muộn): ngày nghỉ theo lịch công ty, Chủ nhật làm bù chạm
 * tới tháng và Chủ nhật làm bù ở tháng khác có công tính vào tháng này. Máy chủ bản cũ không gửi: coi như Chủ nhật nghỉ.
 *
 * Chủ nhật làm bù tính vào tháng của ngày được bù (full-time ngoài Kinh doanh, `followsMakeups` của từng dòng): bảng tháng
 * của ngày được bù có thêm cột Chủ nhật đó; ngày hiện ở bảng mà công tính vào tháng khác có `creditMonth`, vẫn hiện giờ
 * nhưng không cộng vào tổng của tháng.
 */
export interface MonthScreenCalendar {
  /** Ngày nghỉ theo lịch công ty trong tháng: Chủ nhật (trừ Chủ nhật làm bù), ngày lễ, ngày nghỉ bù, ngày cấu hình nghỉ. */
  daysOff: string[]
  /** Ngày lễ chính trong tháng. */
  holidays: string[]
  /** Chủ nhật làm bù → ngày được bù, có Chủ nhật hoặc ngày được bù trong tháng. */
  makeups: { date: string; makeupFor: string }[]
  /** Chủ nhật làm bù ở tháng khác có công tính vào tháng này (cột thêm của bảng). */
  incoming: string[]
}

/** Ngày ở tháng khác thì ghi cả năm. */
const dateIn = (ymd: string, month: string) => (ymd.startsWith(`${month}-`) ? formatDayMonth(ymd) : formatDate(ymd))

/** Ngày nghỉ theo lịch (tô nền như ngày nghỉ); máy chủ bản cũ: Chủ nhật. Ngày ngoài tháng là Chủ nhật làm bù, đi làm. */
export function isScreenDayOff(ymd: string, month: string, calendar: MonthScreenCalendar | undefined): boolean {
  if (!calendar) return weekdayShort(ymd) === 'CN'
  return ymd.startsWith(`${month}-`) && calendar.daysOff.includes(ymd)
}

/** Nhãn ngắn của ngày trên tiêu đề cột: "bù" cho Chủ nhật làm bù, "nghỉ bù", "lễ"; null khi không có gì đặc biệt. */
export function screenDayTag(ymd: string, calendar: MonthScreenCalendar | undefined): string | null {
  if (!calendar) return null
  if (calendar.holidays.includes(ymd)) return 'lễ'
  if (calendar.makeups.some((m) => m.date === ymd)) return 'bù'
  if (calendar.makeups.some((m) => m.makeupFor === ymd)) return 'nghỉ bù'
  return null
}

/** Ghi chú đầy đủ của ngày (tooltip tiêu đề cột), null khi không có gì đặc biệt. */
export function screenDayNote(ymd: string, month: string, calendar: MonthScreenCalendar | undefined): string | null {
  if (!calendar) return null
  if (calendar.holidays.includes(ymd)) return 'Ngày lễ chính'
  const out = calendar.makeups.find((m) => m.date === ymd)
  if (out) {
    const target = `${weekdayShort(out.makeupFor)} ${dateIn(out.makeupFor, month)}`
    return out.makeupFor.startsWith(`${month}-`) && ymd.startsWith(`${month}-`)
      ? `Chủ nhật làm bù cho ${target}`
      : `Chủ nhật làm bù cho ${target}: công tính vào ${formatMonth(out.makeupFor.slice(0, 7)).toLowerCase()} (trừ Kinh doanh, part-time)`
  }
  const by = calendar.makeups.find((m) => m.makeupFor === ymd)
  if (by) return `Nghỉ bù: Chủ nhật ${dateIn(by.date, month)} làm bù (trừ Kinh doanh, part-time)`
  return null
}

/** "công tính vào tháng 1/2027" cho ngày có `creditMonth`. */
export function creditNote(creditMonth: string): string {
  return `công tính vào ${formatMonth(creditMonth).toLowerCase()}`
}

/** Ngày đầu cột: "27" trong tháng, "27/12" khi ở tháng khác (Chủ nhật làm bù tính vào tháng này). */
export function screenDayLabel(ymd: string, month: string): string {
  return ymd.startsWith(`${month}-`) ? ymd.slice(8) : formatDayMonth(ymd)
}
