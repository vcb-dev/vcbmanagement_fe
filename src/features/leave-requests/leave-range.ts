/**
 * Khoảng nghỉ của đơn nghỉ phép, tính cùng cách với máy chủ (`leaveCoverage` / `allocateLeaveDays` ở BE): đi từ ngày bắt
 * đầu, bỏ Chủ nhật, mỗi ngày 1 công; bắt đầu từ ca chiều thì ngày đầu chỉ nghỉ ca chiều; nửa ngày lẻ ở cuối là ca sáng.
 * Chủ nhật nào được tính theo `SundayRule`: Kinh doanh đi làm Chủ nhật nên tính mọi Chủ nhật; bộ phận khác chỉ tính
 * Chủ nhật làm bù (công ty đi làm). Máy chủ báo cả hai ở `/leave-requests/options`.
 * Máy chủ chỉ lưu ngày bắt đầu + số ngày, nên "nghỉ đến" luôn suy ra từ hai thứ đó.
 */

/**
 * Chủ nhật nào tính vào đơn nghỉ: `true` = mọi Chủ nhật (Kinh doanh), `false` = không Chủ nhật nào,
 * tập ngày "YYYY-MM-DD" = chỉ các Chủ nhật làm bù đó.
 */
export type SundayRule = boolean | ReadonlySet<string>

/** Nửa ngày bắt đầu nghỉ: nghỉ từ ca chiều (hoặc ca tối) là nửa ngày sau. */
export type DayHalf = 'morning' | 'afternoon'
/** Ngày cuối nghỉ tới hết buổi sáng, hay tới hết ngày. */
export type EndPart = 'morning' | 'full'

export interface LeaveEnd {
  /** Ngày nghỉ cuối cùng, "YYYY-MM-DD" (không là Chủ nhật, trừ đơn tính cả Chủ nhật). */
  date: string
  part: EndPart
}

export interface ShiftTimes {
  morningStart: string
  morningEnd: string
  afternoonStart: string
  afternoonEnd: string
  saturdayEnd?: string | null
}

const weekday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay()
const isSunday = (ymd: string) => weekday(ymd) === 0

/** Ngày không tính vào đơn nghỉ: Chủ nhật không thuộc `rule`. */
const skips = (ymd: string, rule: SundayRule) => isSunday(ymd) && !(rule === true || (rule !== false && rule.has(ymd)))

function nextDay(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Cùng luật với máy chủ (`shiftAt` + `dayHalfOf`): trước giờ ra ca sáng là nghỉ từ buổi sáng, còn lại là buổi chiều. */
export function startHalfAt(startTime: string, morningEnd = '12:00'): DayHalf {
  return toMinutes(startTime) < toMinutes(morningEnd.slice(0, 5)) ? 'morning' : 'afternoon'
}

/** Ngày nghỉ cuối và nghỉ tới hết buổi sáng hay hết ngày; null khi số ngày không hợp lệ. */
export function leaveEnd(startDate: string, startHalf: DayHalf, days: number, sundays: SundayRule = false): LeaveEnd | null {
  let halves = Math.round(days * 2)
  if (!startDate || !(halves > 0) || halves !== days * 2) return null
  let day = startDate
  let first = true
  let end: LeaveEnd | null = null
  while (halves > 0) {
    if (!skips(day, sundays)) {
      const afternoonOnly = first && startHalf === 'afternoon'
      const take = Math.min(afternoonOnly ? 1 : 2, halves)
      // Lấy 2 nửa, hoặc chỉ nửa chiều của ngày đầu: nghỉ hết ngày. Nửa lẻ ở cuối là buổi sáng.
      end = { date: day, part: take === 2 || afternoonOnly ? 'full' : 'morning' }
      halves -= take
    }
    first = false
    day = nextDay(day)
  }
  return end
}

/**
 * Số ngày nghỉ từ lúc bắt đầu tới hết buổi sáng / hết ngày `endDate` (bỏ Chủ nhật không thuộc `sundays`), theo 0,5.
 * null khi nghỉ đến trước (hoặc đúng lúc) bắt đầu.
 */
export function leaveDaysBetween(
  startDate: string,
  startHalf: DayHalf,
  endDate: string,
  endPart: EndPart,
  sundays: SundayRule = false,
): number | null {
  if (!startDate || !endDate || endDate < startDate) return null
  let halves = 0
  for (let day = startDate; day <= endDate; day = nextDay(day)) {
    if (skips(day, sundays)) continue
    const morning = !(day === startDate && startHalf === 'afternoon')
    const afternoon = !(day === endDate && endPart === 'morning')
    halves += (morning ? 1 : 0) + (afternoon ? 1 : 0)
  }
  return halves > 0 ? halves / 2 : null
}

/**
 * Lúc đi làm lại: chiều cùng ngày nếu chỉ nghỉ tới hết buổi sáng, không thì sáng ngày làm việc kế tiếp
 * (bỏ Chủ nhật không thuộc `sundays`: Kinh doanh đi làm cả Chủ nhật, công ty đi làm Chủ nhật làm bù).
 */
export function returnToWork(end: LeaveEnd, sundays: SundayRule = false): { date: string; half: DayHalf } {
  if (end.part === 'morning') return { date: end.date, half: 'afternoon' }
  let day = nextDay(end.date)
  while (skips(day, sundays)) day = nextDay(day)
  return { date: day, half: 'morning' }
}

/**
 * Giờ hết nghỉ của ngày cuối: hết buổi sáng là giờ ra ca sáng; hết ngày là giờ ra ca chiều (thứ 7 có giờ ra riêng thì theo đó,
 * Chủ nhật làm bù cho thứ 7 (`saturdayMakeups`) cũng vậy).
 */
export function endTimeOf(end: LeaveEnd, shifts: ShiftTimes, saturdayMakeups: readonly string[] = []): string {
  if (end.part === 'morning') return shifts.morningEnd.slice(0, 5)
  const saturday = (weekday(end.date) === 6 || saturdayMakeups.includes(end.date)) && shifts.saturdayEnd
  return (saturday ? shifts.saturdayEnd! : shifts.afternoonEnd).slice(0, 5)
}

/** Giờ vào ca của nửa ngày đi làm lại. */
export function startTimeOf(half: DayHalf, shifts: ShiftTimes): string {
  return (half === 'morning' ? shifts.morningStart : shifts.afternoonStart).slice(0, 5)
}

/** Các Chủ nhật nằm giữa ngày bắt đầu và ngày nghỉ cuối mà không tính vào số ngày nghỉ (không thuộc `sundays`). */
export function sundaysBetween(startDate: string, endDate: string, sundays: SundayRule = false): string[] {
  const skipped: string[] = []
  for (let day = startDate; day <= endDate; day = nextDay(day)) if (skips(day, sundays)) skipped.push(day)
  return skipped
}
