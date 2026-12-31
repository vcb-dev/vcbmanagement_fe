/**
 * Khoảng làm việc ngoài văn phòng (ngày giờ bắt đầu → ngày giờ kết thúc), cùng luật với máy chủ (`offsiteDates` ở BE):
 * ngày đầu từ giờ bắt đầu, các ngày giữa cả ngày, ngày cuối tới giờ kết thúc. Ngày bắt đầu, ngày kết thúc luôn tính; ngày nghỉ
 * nằm giữa khoảng thì bỏ.
 */
import { endsLikeSaturday, scheduleOnDay } from '@/features/attendance/saturday-hours'
import type { OffsiteCalendar, RequestShift } from './leave-requests.types'

/** Như máy chủ: mỗi đơn làm việc ngoài văn phòng tối đa 60 ngày, tính cả ngày nghỉ ở giữa. */
export const MAX_OFFSITE_DAYS = 60

interface DayTimes {
  afternoonStart: string
  afternoonEnd: string
  saturdayEnd?: string | null
  evening?: { start: string; end: string } | null
}

const DAY_MS = 86_400_000
const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`)

/** Số ngày trên lịch từ `start` đến `end`, tính cả hai đầu. */
export const spanDays = (start: string, end: string) => Math.round((utc(end).getTime() - utc(start).getTime()) / DAY_MS) + 1

/** Ngày nghỉ theo lịch công ty. Kinh doanh (`includeSundays`) đi làm Chủ nhật và ngày nghỉ bù, chỉ nghỉ ngày lễ chính. */
export function isOffsiteDayOff(ymd: string, calendar: OffsiteCalendar | undefined, includeSundays: boolean): boolean {
  if (includeSundays) return !!calendar?.holidays.includes(ymd)
  if (utc(ymd).getUTCDay() === 0) return !calendar?.workingSundays.includes(ymd)
  return !!calendar?.daysOff.includes(ymd)
}

/** Các ngày đơn tính (`counted`) và ngày nghỉ ở giữa bị bỏ (`skipped`). */
export function splitOffsiteDays(
  start: string,
  end: string,
  calendar: OffsiteCalendar | undefined,
  includeSundays: boolean,
): { counted: string[]; skipped: string[] } {
  const counted: string[] = []
  const skipped: string[] = []
  for (let t = utc(start).getTime(); t <= utc(end).getTime(); t += DAY_MS) {
    const day = new Date(t).toISOString().slice(0, 10)
    const middle = day !== start && day !== end
    ;(middle && isOffsiteDayOff(day, calendar, includeSundays) ? skipped : counted).push(day)
  }
  return { counted, skipped }
}

/** Giờ ra ca chiều của ngày đó: thứ 7 và Chủ nhật làm bù cho thứ 7 theo giờ về thứ 7. */
function afternoonEndOf(ymd: string, schedule: DayTimes, saturdayMakeups: readonly string[]): string {
  return scheduleOnDay(schedule, endsLikeSaturday(ymd) || saturdayMakeups.includes(ymd)).afternoonEnd.slice(0, 5)
}

/** Giờ kết thúc mặc định: hết ca cuối của ngày đó (ca tối nếu bộ phận có), tức là làm ngoài tới hết ngày. */
export function endOfWorkday(ymd: string, schedule: DayTimes | undefined, saturdayMakeups: readonly string[] = []): string {
  if (!schedule) return '17:30'
  return schedule.evening ? schedule.evening.end.slice(0, 5) : afternoonEndOf(ymd, schedule, saturdayMakeups)
}

/** Đơn kết thúc giữa ca chiều hay ca tối, nên lượt ra của ca đó vẫn phải chấm. */
export function endsMidShift(ymd: string, endTime: string, schedule: DayTimes | undefined, saturdayMakeups: readonly string[] = []): boolean {
  if (!schedule || !endTime) return false
  const evening = schedule.evening
  return (
    endTime < afternoonEndOf(ymd, schedule, saturdayMakeups) ||
    (!!evening && endTime > evening.start.slice(0, 5) && endTime < evening.end.slice(0, 5))
  )
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

type ShiftTimes = DayTimes & { morningStart: string; morningEnd: string }

function shiftsOf(schedule: ShiftTimes): { shift: RequestShift; start: string; end: string }[] {
  const evening = schedule.evening
  return [
    { shift: 'morning' as const, start: schedule.morningStart, end: schedule.morningEnd },
    { shift: 'afternoon' as const, start: schedule.afternoonStart, end: schedule.afternoonEnd },
    ...(evening ? [{ shift: 'evening' as const, start: evening.start, end: evening.end }] : []),
  ].map((s) => ({ ...s, start: s.start.slice(0, 5), end: s.end.slice(0, 5) }))
}

/**
 * Part-time: giờ kết thúc mặc định của đơn trong một ngày là hết ca đang làm lúc bắt đầu (ca chiều thứ 7 theo giờ về thứ 7),
 * vì mỗi ngày thường chỉ làm một ca và giờ trên đơn là giờ được tính. Bắt đầu sau ca cuối thì để hết ngày làm việc.
 */
export function endOfShiftAt(ymd: string, startTime: string, schedule: ShiftTimes | undefined): string {
  if (!schedule) return endOfWorkday(ymd, schedule)
  const shift = shiftsOf(scheduleOnDay(schedule, endsLikeSaturday(ymd))).find((s) => startTime < s.end)
  return shift?.end ?? endOfWorkday(ymd, schedule)
}

/** Đơn nhiều ngày: mỗi ngày tính tối đa 2 ca, như máy chủ (`SHIFTS_PER_DAY`). */
const SHIFTS_PER_DAY = 2

/**
 * Part-time: số phút được tính theo giờ trên đơn, từng ca của một ngày (cùng luật với `offsiteShiftMinutes` ở BE), chưa xét ca đã
 * chấm công. `to` null = đến hết ngày.
 */
function shiftMinutes(schedule: ShiftTimes, from: string, to: string | null, limit: number): { shift: RequestShift; minutes: number }[] {
  return shiftsOf(schedule)
    .map(({ shift, start, end }) => ({
      shift,
      minutes: Math.min(toMinutes(end), to === null ? Infinity : toMinutes(to)) - Math.max(toMinutes(start), toMinutes(from)),
    }))
    .filter((s) => s.minutes > 0)
    .slice(0, limit)
}

/** Part-time: tổng số phút của đơn và từng ca (chỉ khi đơn trong một ngày). `days`: các ngày đơn tính. */
export function requestMinutes(
  days: readonly string[],
  start: { date: string; time: string },
  end: { date: string; time: string },
  schedule: ShiftTimes,
): { total: number; shifts: { shift: RequestShift; minutes: number }[] } {
  const oneDay = start.date === end.date
  const perDay = days.map((d) =>
    shiftMinutes(
      schedule,
      d === start.date ? start.time : '00:00',
      d === end.date ? end.time : null,
      oneDay ? Infinity : SHIFTS_PER_DAY,
    ),
  )
  return {
    total: perDay.flat().reduce((n, s) => n + s.minutes, 0),
    shifts: oneDay ? perDay.flat() : [],
  }
}
