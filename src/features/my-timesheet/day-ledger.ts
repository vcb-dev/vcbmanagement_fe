import type { WorkSchedule } from '@/features/attendance/attendance.types'
import { endsLikeSaturday, isSaturday, scheduleOnDay } from '@/features/attendance/saturday-hours'
import type { PartTimeDayView, PartTimeShiftView, WorkShift } from '@/features/part-time/part-time.types'
import { daysOfMonth, isShiftMissing, isWholeDayWithoutLunch } from './day-status'
import type { DayRecord, DayShift, LeaveDay, LeavePart, OffsiteDay, OvertimeDay } from './my-timesheet.types'

/** Một ca trong một ngày của bảng theo ngày, chung cho toàn thời gian và part-time. */
export interface LedgerShift {
  key: WorkShift
  /** Giờ ca chuẩn, phút tính từ 00:00. */
  window: { start: number; end: number }
  /** `offsite`: không chấm ca này, được đơn làm việc ngoài văn phòng đã duyệt phủ (tính công như đã chấm). */
  mode: 'offline' | 'online' | 'offsite' | 'none'
  inAt: string | null
  outAt: string | null
  lateMinutes: number
  lateLevel: number | null
  earlyMinutes: number
  /**
   * Thiếu giờ vào hoặc giờ ra. Hôm nay hiện ngay khi mốc đó đã quá giờ, kể cả khi mốc kia còn trống mà vẫn chấm được.
   * Ca không có cả hai mốc và đã hết giờ chấm là không làm (`isShiftOff`), không phải thiếu chấm.
   */
  missing: boolean
  /** Giờ vào đã quá hạn mà chưa chấm. */
  inClosed?: boolean
  /** Giờ ra đã quá hạn mà chưa chấm. */
  outClosed?: boolean
  /** Hôm nay đã vào nhưng chưa ra. */
  inProgress: boolean
  /** Lượt vào, lượt ra được đơn làm việc ngoài văn phòng phủ (không cần chấm). */
  offsiteSlots?: [boolean, boolean]
  /** Phần được phủ của ca này thuộc đơn làm việc online (ghi "Online" thay cho "Ngoài VP"). */
  offsiteOnline?: boolean
  /** Ca nằm trong đơn nghỉ phép có trừ phép năm: chỉ tính công phép, giờ chấm (nếu có) không tính công, muộn, thiếu. */
  onLeave?: boolean
  workedMinutes: number | null
  /** Giờ do quản lý ghi (part-time: ca online hoặc giờ bổ sung). */
  entry: PartTimeShiftView['entry']
  /** Part-time: ca tính giờ theo đơn làm ngoài văn phòng đã duyệt. */
  request?: PartTimeShiftView['request']
}

/**
 * Ca không làm: không có giờ vào lẫn giờ ra và cả hai đã hết giờ chấm (ngày cũ, hoặc hôm nay đã quá giờ ca đó). Không tính là
 * thiếu in/out, cùng cách đếm với BE (`missingPunchCount` chỉ đếm ca có một mốc). Ca được đơn ngoài văn phòng phủ hoặc nghỉ
 * phép thì không phải; part-time tự chọn ca nên không xét.
 */
export function isShiftOff(s: LedgerShift): boolean {
  return s.mode === 'none' && !s.onLeave && !!s.inClosed && !!s.outClosed
}

/** `off`: ngày nghỉ theo lịch ngày nghỉ của tháng (mặc định Chủ nhật) mà không chấm công. */
export type LedgerDayKind = 'worked' | 'half' | 'online' | 'missing' | 'live' | 'absent' | 'off'

export interface LedgerDay {
  date: string
  isToday: boolean
  kind: LedgerDayKind
  shifts: LedgerShift[]
  /** Ngày nghỉ theo lịch ngày nghỉ của tháng (Chủ nhật nghỉ, ngày lễ…); part-time luôn theo Chủ nhật. */
  dayOff: boolean
  /** Có đơn làm việc ngoài văn phòng đã duyệt: từ giờ này ("HH:mm") đến `offsiteTo` được tính công, không cần chấm. */
  offsiteFrom: string | null
  /** Giờ kết thúc làm ngoài văn phòng trong ngày ("HH:mm"); null khi đến hết ngày hoặc không có đơn. */
  offsiteTo: string | null
  /** Giờ bắt đầu đơn làm việc online trong ngày ("HH:mm"); null khi không có. */
  offsiteOnlineFrom: string | null
  /** Nghỉ phép có trừ phép năm theo đơn đã duyệt; null khi ngày đó không nghỉ phép. */
  leavePart: LeavePart | null
  /** Ghi chú của ngày nghỉ, vd "Nghỉ lễ Quốc khánh"; null khi không có. */
  dayOffNote: string | null
  /** Vào sáng, ra chiều, không chấm trưa: vẫn đủ ngày. */
  noLunch: boolean
  workedMinutes: number | null
  /**
   * Toàn thời gian: công của ngày (0 / 0,5 / 1): công máy, cộng ca làm online theo đơn (phần này ở Chốt công tháng
   * tính vào công làm online 80% lương, không vào công máy).
   */
  workdays: number | null
  /** Part-time: số phút offline và online trong ca. */
  offlineMinutes: number
  onlineMinutes: number
  overtime: number
  record: DayRecord | undefined
  lateCount: number
  earlyCount: number
  missingCount: number
  /**
   * Toàn thời gian: ngày thường đã qua mà không có lượt chấm nào, nên 0 công máy.
   * Có thể là ngày nghỉ phép, lễ (quản lý nhập riêng). Part-time luôn false vì tự chọn ca.
   */
  unpunched: boolean
}

export const SHIFT_NAME: Record<WorkShift, string> = { morning: 'Sáng', afternoon: 'Chiều', evening: 'Tối' }

export const LEDGER_KIND_LABEL: Record<LedgerDayKind, string> = {
  worked: 'Đủ ngày',
  half: 'Nửa ngày',
  online: 'Online',
  missing: 'Thiếu mốc',
  live: 'Đang làm',
  absent: 'Không chấm công',
  off: 'Ngày nghỉ',
}

/** Cùng mốc với BE: hết giờ vào thì hiện thiếu mốc đó, không đợi đủ cả vào và ra. */
const MORNING_IN_CLOSES = 9 * 60 + 30
const AFTERNOON_IN_OPENS = 13 * 60
const AFTERNOON_IN_CLOSES = 14 * 60 + 30
const SALES_EVENING_IN_CLOSES = 19 * 60
const CHECKOUT_GRACE = 30

/**
 * Mốc này không còn chấm được. Ngày đã qua thì mọi mốc sáng/chiều đều đóng.
 * Hôm nay: vào sáng đóng từ 09:30, ra sáng từ 13:00, vào chiều từ 14:30.
 * Ra chiều: văn phòng và Kinh doanh còn đến hết ngày. Livestream giữ ca chiều và ca tối mở đến 23:59.
 * Kinh doanh: vào ca tối đóng từ 19:00. Ra ca tối hôm nay còn đến 23:59; sang ngày sau, có vào mà không ra thì là không check-out.
 */
function punchClosed(
  key: WorkShift,
  which: 0 | 1,
  isToday: boolean,
  now: number | null,
  schedule: WorkSchedule,
  holdOpen = false,
): boolean {
  // Livestream: vào và ra ca chiều, ca tối còn chấm đến 23:59, kể cả ra ca chiều lúc 22:30.
  if (holdOpen && (key === 'afternoon' || key === 'evening')) return !isToday
  if (key === 'evening') {
    const evening = schedule.evening
    if (!evening) return false
    const gap = hhmm(evening.start) > hhmm(schedule.afternoonEnd)
    if (which === 0) {
      if (!gap) return false
      if (!isToday) return true
      return now != null && now >= SALES_EVENING_IN_CLOSES
    }
    return false
  }
  if (!isToday) return true
  if (now == null) return false
  if (key === 'morning') return now >= (which === 0 ? MORNING_IN_CLOSES : AFTERNOON_IN_OPENS)
  if (which === 0) return now >= AFTERNOON_IN_CLOSES
  const evening = schedule.evening
  if (!evening) return false
  if (hhmm(evening.start) > hhmm(schedule.afternoonEnd)) return false
  return now >= hhmm(schedule.afternoonEnd) + CHECKOUT_GRACE
}

const TZ = 'Asia/Ho_Chi_Minh'
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ })

/** ISO → số phút tính từ 00:00 theo giờ Việt Nam. */
export function minuteOfDay(iso: string): number {
  const [h, m] = clock.format(new Date(iso)).split(':').map(Number)
  return h * 60 + m
}

/** "08:00" → 480 */
export function hhmm(value: string): number {
  const [h, m] = value.split(':').map(Number)
  return h * 60 + m
}

export function isSunday(ymd: string): boolean {
  return new Date(`${ymd}T00:00:00Z`).getUTCDay() === 0
}

/** Lịch ngày nghỉ của tháng đang xem: ngày nào nghỉ và ghi chú của ngày đó. */
export interface DayOffCalendar {
  isDayOff: (ymd: string) => boolean
  noteOf: (ymd: string) => string | null
}

/** Chưa có lịch ngày nghỉ (part-time, hoặc máy chủ chưa trả): Chủ nhật nghỉ. */
export const SUNDAYS_OFF: DayOffCalendar = { isDayOff: isSunday, noteOf: () => null }

/**
 * Lịch ngày nghỉ từ `fullTime.daysOff` của /timesheets/me (quản lý cấu hình ở màn Ngày nghỉ & công chuẩn):
 * Chủ nhật đi làm thì không còn là ngày nghỉ, ngày lễ thì là ngày nghỉ. Ngày ngoài tháng vẫn theo Chủ nhật.
 * Ngày nghỉ bù không ghi chú thì ghi Chủ nhật đã làm bù cho ngày đó.
 */
export function dayOffCalendar(
  month: string,
  daysOff: readonly { date: string; note: string | null; makeupBy?: string | null }[] | null | undefined,
): DayOffCalendar {
  if (!daysOff) return SUNDAYS_OFF
  const notes = new Map(
    daysOff.map((d) => [
      d.date,
      d.note ?? (d.makeupBy ? `Nghỉ bù (đã làm CN ${d.makeupBy.slice(8)}/${d.makeupBy.slice(5, 7)})` : null),
    ]),
  )
  return {
    isDayOff: (ymd) => (ymd.startsWith(month) ? notes.has(ymd) : isSunday(ymd)),
    noteOf: (ymd) => notes.get(ymd) ?? null,
  }
}

/** Các ngày hiện trên bảng: cả tháng nếu tháng đã qua, tới hôm nay nếu là tháng đang chạy. */
export function ledgerDates(month: string, today: string): string[] {
  return daysOfMonth(month).filter((ymd) => ymd <= today)
}

function fullTimeShift(
  key: WorkShift,
  shift: DayShift,
  record: DayRecord,
  window: LedgerShift['window'],
  live: boolean,
  nowMinutes: number | null,
  schedule: WorkSchedule,
  noLunch: boolean,
  holdOpen = false,
): LedgerShift {
  const has = !!(shift.inAt || shift.outAt)
  const unpaired = isShiftMissing(key, record, live)
  const inClosed = !shift.inAt && !(noLunch && key === 'afternoon') && (punchClosed(key, 0, live, nowMinutes, schedule, holdOpen) || !!shift.outAt)
  const outClosed = !shift.outAt && !(noLunch && key === 'morning') && (punchClosed(key, 1, live, nowMinutes, schedule, holdOpen) || unpaired)
  const missing = unpaired || (has ? inClosed || outClosed : inClosed !== outClosed)
  return {
    key,
    window,
    mode: has ? 'offline' : 'none',
    inAt: shift.inAt,
    outAt: shift.outAt,
    lateMinutes: shift.lateMinutes ?? 0,
    lateLevel: shift.lateLevel,
    earlyMinutes: shift.earlyMinutes ?? 0,
    missing,
    inClosed,
    outClosed,
    inProgress: live && !!shift.inAt && !shift.outAt && !outClosed,
    workedMinutes: shift.workedMinutes,
    entry: null,
  }
}

/** Livestream: số phút tối thiểu để một ca được 1 công, và giờ tính công trễ hơn giờ ca bao nhiêu phút (như BE). */
const LIVE_SHIFT_MINUTES = 240
const LIVE_COUNT_OFFSET = 15

/**
 * Công máy của một ngày, cùng cách tính với BE: ca nào có chấm công (giờ vào hoặc giờ ra) được 0,5 công,
 * tối đa 1,5 công / ngày. Quên một mốc vẫn được tính công, chỉ ghi nhận là thiếu chấm.
 * Livestream: mỗi ca đủ 4 tiếng được 1 công. `saturday`: ngày theo giờ về thứ 7 (thứ 7, hoặc Chủ nhật làm bù cho thứ 7) thì
 * ca bị cắt ngắn (ca chiều) chỉ cần làm tới giờ về; ca hết trước đó hoặc bắt đầu sau đó vẫn là 4 tiếng.
 */
export function machineWorkdays(
  record: DayRecord,
  schedule?: { canPickShift?: boolean; saturdayEnd?: string | null; morningStart: string; afternoonStart: string; evening?: { start: string } | null },
  saturday = isSaturday(record.workDate),
): number {
  if (schedule?.canPickShift) {
    const shiftThreshold = (shiftStart: string | undefined) => {
      if (!saturday || !schedule.saturdayEnd || !shiftStart) return LIVE_SHIFT_MINUTES
      const untilEnd = hhmm(schedule.saturdayEnd) - (hhmm(shiftStart) + LIVE_COUNT_OFFSET)
      return untilEnd > 0 ? Math.min(LIVE_SHIFT_MINUTES, untilEnd) : LIVE_SHIFT_MINUTES
    }
    const shiftOk = (s: DayShift | null | undefined, threshold: number) =>
      s?.workedMinutes != null && s.workedMinutes >= threshold ? 1 : 0
    return shiftOk(record.morning, shiftThreshold(schedule.morningStart))
      + shiftOk(record.afternoon, shiftThreshold(schedule.afternoonStart))
      + shiftOk(record.evening, shiftThreshold(schedule.evening?.start))
  }
  const half = (s: DayShift | null | undefined) => (s && (s.inAt || s.outAt) ? 0.5 : 0)
  return Math.min(1.5, half(record.morning) + half(record.afternoon) + half(record.evening))
}

function kindOf(shifts: LedgerShift[], dayOff: boolean, isToday: boolean, noLunch: boolean): LedgerDayKind {
  const active = shifts.filter((s) => s.mode !== 'none' && !s.onLeave)
  if (active.length === 0) return dayOff ? 'off' : 'absent'
  if (active.some((s) => s.missing)) return 'missing'
  if (isToday && active.some((s) => s.inProgress)) return 'live'
  if (active.every((s) => s.mode === 'online')) return 'online'
  if (noLunch) return 'worked'
  const scheduled = shifts.filter((s) => s.key !== 'evening').length
  return active.length >= scheduled ? 'worked' : 'half'
}

/** Một ngày tối đa 2 ca (bộ phận có ca tối làm 2 trong 3 ca): đơn ngoài văn phòng không phủ thêm ca khi đã đủ. */
const SHIFTS_PER_DAY = 2

/** Phần đơn làm việc ngoài văn phòng phủ trong một ngày, phút từ 00:00. */
interface OffsiteSpan {
  from: number
  /** null = đến hết ngày. */
  to: number | null
  /** Giờ đơn làm việc online, ca có giờ ra từ đó trở đi ghi "Online"; null khi không có. */
  onlineFrom: number | null
  /** Giờ ra ca chiều của ngày đó (thứ 7 về sớm hơn). */
  afternoonEnd: number
  isToday: boolean
}

/**
 * Phần đơn làm việc ngoài văn phòng phủ, cùng luật với BE (common/utils/offsite-cover): lượt vào ca có giờ vào, lượt ra ca có
 * giờ ra nằm trong khoảng của đơn không cần chấm, không tính muộn / về sớm; ca chưa chấm gì được tính công (chế độ `offsite`)
 * khi ngày chưa đủ 2 ca. Đơn chỉ phủ một lượt của ca thì lượt còn lại vẫn phải chấm: hôm nay thì chỉ báo thiếu khi đã quá giờ.
 */
function coverOffsite(shifts: LedgerShift[], { from, to, onlineFrom, afternoonEnd, isToday }: OffsiteSpan): LedgerShift[] {
  const until = to ?? 24 * 60
  let worked = shifts.filter((s) => s.mode !== 'none').length
  return shifts.map((s) => {
    // Ca tối của ngày chấm ở bộ phận cũ: lịch ca hiện tại không có ca này nên đơn không phủ.
    if (s.window.start === s.window.end) return s
    const inCovered = s.window.start >= from && s.window.start < until
    const outCovered = s.window.end >= from && (s.key === 'afternoon' ? afternoonEnd : s.window.end) <= until
    if (!inCovered && !outCovered) return s
    const offsiteOnline = onlineFrom !== null && s.window.end >= onlineFrom
    if (s.mode === 'none') {
      if (worked >= SHIFTS_PER_DAY) return s
      worked++
      const inClosed = !inCovered && (!isToday || !!s.inClosed)
      const outClosed = !outCovered && (!isToday || !!s.outClosed)
      return {
        ...s,
        mode: 'offsite',
        offsiteSlots: [inCovered, outCovered],
        offsiteOnline,
        inClosed,
        outClosed,
        missing: inClosed || outClosed,
        lateMinutes: 0,
        earlyMinutes: 0,
      }
    }
    const inClosed = !!s.inClosed && !inCovered
    const outClosed = !!s.outClosed && !outCovered
    return {
      ...s,
      offsiteSlots: [inCovered, outCovered],
      offsiteOnline,
      inClosed,
      outClosed,
      missing: inClosed || outClosed,
      lateMinutes: inCovered ? 0 : s.lateMinutes,
      lateLevel: inCovered ? null : s.lateLevel,
      earlyMinutes: outCovered ? 0 : s.earlyMinutes,
    }
  })
}

/** Ca thuộc phần ngày nghỉ phép, cùng luật với BE (common/utils/leave-cover): nghỉ buổi chiều gồm cả ca tối. */
export const LEAVE_SHIFTS: Record<LeavePart, readonly WorkShift[]> = {
  full: ['morning', 'afternoon', 'evening'],
  morning: ['morning'],
  afternoon: ['afternoon', 'evening'],
}

/**
 * Ca nghỉ phép chỉ tính công phép: giờ chấm (nếu có) vẫn hiện nhưng không tính muộn, về sớm, thiếu chấm; ca chỉ được đơn
 * ngoài văn phòng phủ thì không còn là ca được phủ.
 */
function markLeave(shifts: LedgerShift[], part: LeavePart | null): LedgerShift[] {
  if (!part) return shifts
  return shifts.map((s) =>
    LEAVE_SHIFTS[part].includes(s.key)
      ? {
          ...s,
          mode: s.mode === 'offsite' ? 'none' : s.mode,
          onLeave: true,
          offsiteSlots: undefined,
          offsiteOnline: undefined,
          missing: false,
          inClosed: false,
          outClosed: false,
          inProgress: false,
          lateMinutes: 0,
          lateLevel: null,
          earlyMinutes: 0,
        }
      : s,
  )
}

const NO_SHIFT: DayShift = { inAt: null, outAt: null, lateMinutes: null, earlyMinutes: null, lateLevel: null, workedMinutes: null }

/** Dòng chấm công bỏ các ca nghỉ phép, để tính công máy, muộn, thiếu của ngày như BE. */
export function withoutLeave(record: DayRecord, part: LeavePart): DayRecord {
  const shifts = LEAVE_SHIFTS[part]
  return {
    ...record,
    morning: shifts.includes('morning') ? NO_SHIFT : record.morning,
    afternoon: shifts.includes('afternoon') ? NO_SHIFT : record.afternoon,
    evening: record.evening && shifts.includes('evening') ? NO_SHIFT : record.evening,
  }
}

/**
 * Bảng theo ngày của nhân sự toàn thời gian, dựng từ chấm công và tăng ca theo ngày.
 * `calendar`: ngày nghỉ theo lịch ngày nghỉ của tháng; ngày nghỉ không chấm công thì không tính là thiếu công.
 * `offsiteDays`: ngày có đơn làm việc ngoài văn phòng đã duyệt, giờ bắt đầu và giờ kết thúc ("HH:mm").
 * `leaveDays`: ngày nghỉ phép có trừ phép năm theo đơn đã duyệt; ca nghỉ phép không tính công máy dù có chấm.
 * `makeups`: Chủ nhật làm bù; bù cho thứ 7 thì tính công theo giờ về thứ 7.
 */
export function fullTimeLedger(
  dates: string[],
  records: Map<string, DayRecord>,
  overtimeDays: OvertimeDay[],
  schedule: WorkSchedule,
  today: string,
  calendar: DayOffCalendar = SUNDAYS_OFF,
  offsiteDays: readonly OffsiteDay[] = [],
  holdOpen = false,
  leaveDays: readonly LeaveDay[] = [],
  makeups: readonly { date: string; makeupFor: string }[] = [],
): LedgerDay[] {
  const offsiteOf = new Map(offsiteDays.map((d) => [d.date, d]))
  const leaveOf = new Map(leaveDays.map((d) => [d.date, d.part]))
  const overtime = new Map(overtimeDays.map((o) => [o.date, o.workdays]))
  const nowMinutes = minuteOfDay(new Date().toISOString())
  const windows = {
    morning: { start: hhmm(schedule.morningStart), end: hhmm(schedule.morningEnd) },
    afternoon: { start: hhmm(schedule.afternoonStart), end: hhmm(schedule.afternoonEnd) },
    evening: schedule.evening ? { start: hhmm(schedule.evening.start), end: hhmm(schedule.evening.end) } : null,
  }
  return dates.map((date) => {
    const record = records.get(date)
    const isToday = date === today
    const dayOff = calendar.isDayOff(date)
    // Ca tối hiện khi bộ phận có ca tối, hoặc ngày đó có chấm ca tối (đổi bộ phận giữa tháng).
    const eveningWindow = windows.evening ?? (record?.evening ? { start: 0, end: 0 } : null)
    const noLunch = !!record && isWholeDayWithoutLunch(record)
    const live = isToday && !dayOff
    const offsiteFrom = offsiteOf.get(date)?.from ?? null
    const offsiteTo = offsiteOf.get(date)?.to ?? null
    const offsiteOnlineFrom = offsiteOf.get(date)?.onlineFrom ?? null
    const punched: LedgerShift[] = record
      ? [
          fullTimeShift('morning', record.morning, record, windows.morning, isToday, nowMinutes, schedule, noLunch, holdOpen),
          fullTimeShift('afternoon', record.afternoon, record, windows.afternoon, isToday, nowMinutes, schedule, noLunch, holdOpen),
          ...(eveningWindow
            ? [
                record.evening
                  ? fullTimeShift('evening', record.evening, record, eveningWindow, isToday, nowMinutes, schedule, noLunch, holdOpen)
                  : closeEmpty(emptyShift('evening', eveningWindow), live, nowMinutes, schedule, holdOpen),
              ]
            : []),
        ]
      : [
          closeEmpty(emptyShift('morning', windows.morning), live, nowMinutes, schedule, holdOpen),
          closeEmpty(emptyShift('afternoon', windows.afternoon), live, nowMinutes, schedule, holdOpen),
          ...(windows.evening ? [closeEmpty(emptyShift('evening', windows.evening), live, nowMinutes, schedule, holdOpen)] : []),
        ]
    const leavePart = leaveOf.get(date) ?? null
    const shifts = markLeave(
      offsiteFrom === null
        ? punched
        : coverOffsite(punched, {
            from: hhmm(offsiteFrom),
            to: offsiteTo === null ? null : hhmm(offsiteTo),
            onlineFrom: offsiteOnlineFrom === null ? null : hhmm(offsiteOnlineFrom),
            afternoonEnd: hhmm(scheduleOnDay(schedule, endsLikeSaturday(date, makeups)).afternoonEnd),
            isToday,
          }),
      leavePart,
    )
    const covered = shifts.filter((s) => s.mode === 'offsite').length
    const counted = record && leavePart ? withoutLeave(record, leavePart) : record
    return {
      date,
      isToday,
      kind: kindOf(shifts, dayOff, isToday, noLunch),
      shifts,
      dayOff,
      offsiteFrom,
      offsiteTo,
      offsiteOnlineFrom,
      leavePart,
      dayOffNote: dayOff ? calendar.noteOf(date) : null,
      noLunch,
      workedMinutes: record?.workedMinutes ?? null,
      workdays:
        counted || covered
          ? Math.min(1.5, (counted ? machineWorkdays(counted, schedule, endsLikeSaturday(date, makeups)) : 0) + covered * 0.5)
          : !isToday && !dayOff
            ? 0
            : null,
      offlineMinutes: 0,
      onlineMinutes: 0,
      overtime: overtime.get(date) ?? 0,
      record,
      lateCount: shifts.filter((s) => s.lateMinutes > 0).length,
      earlyCount: shifts.filter((s) => s.earlyMinutes > 0).length,
      missingCount: shifts.filter((s) => s.missing).length,
      unpunched: !record && !covered && !leavePart && !isToday && !dayOff,
    }
  })
}

/** Hôm nay chưa có giờ: hết giờ một mốc thì ô đó hiện không check-in / không check-out, hết giờ cả hai mốc thì là ca không làm. */
function closeEmpty(
  shift: LedgerShift,
  live: boolean,
  nowMinutes: number | null,
  schedule: WorkSchedule,
  holdOpen = false,
): LedgerShift {
  if (!live) return shift
  const inClosed = punchClosed(shift.key, 0, true, nowMinutes, schedule, holdOpen)
  const outClosed = punchClosed(shift.key, 1, true, nowMinutes, schedule, holdOpen)
  if (!inClosed && !outClosed) return shift
  return { ...shift, inClosed, outClosed, missing: inClosed !== outClosed }
}

function emptyShift(key: WorkShift, window: LedgerShift['window']): LedgerShift {
  return {
    key,
    window,
    mode: 'none',
    inAt: null,
    outAt: null,
    lateMinutes: 0,
    lateLevel: null,
    earlyMinutes: 0,
    missing: false,
    inProgress: false,
    workedMinutes: null,
    entry: null,
  }
}

/** Bảng theo ngày của nhân sự part-time, dựng từ các ca đã tính ở `/timesheets/me/days`. */
export function partTimeLedger(
  dates: string[],
  days: Map<string, PartTimeDayView>,
  records: Map<string, DayRecord>,
  schedule: WorkSchedule,
  today: string,
): LedgerDay[] {
  const fallback: { key: WorkShift; start: string; end: string }[] = [
    { key: 'morning', start: schedule.morningStart, end: schedule.morningEnd },
    { key: 'afternoon', start: schedule.afternoonStart, end: schedule.afternoonEnd },
    ...(schedule.evening ? [{ key: 'evening' as const, start: schedule.evening.start, end: schedule.evening.end }] : []),
  ]
  return dates.map((date) => {
    const day = days.get(date)
    const isToday = date === today
    const shifts: LedgerShift[] = fallback.map(({ key, start, end }) => {
      const s = day?.shifts.find((x) => x.shift === key)
      if (!s) return emptyShift(key, { start: hhmm(start), end: hhmm(end) })
      return {
        key,
        window: { start: hhmm(s.window.start), end: hhmm(s.window.end) },
        mode: s.mode,
        inAt: s.inAt,
        outAt: s.outAt,
        lateMinutes: s.lateMinutes,
        lateLevel: s.lateLevel,
        earlyMinutes: s.earlyMinutes,
        missing: s.missing,
        inProgress: s.inProgress,
        workedMinutes: s.mode === 'none' ? null : s.minutes,
        entry: s.entry,
        request: s.request,
      }
    })
    const record = records.get(date)
    const offline = day?.offlineMinutes ?? 0
    const online = day?.onlineMinutes ?? 0
    const dayOff = isSunday(date)
    const kind = kindOf(shifts, dayOff, isToday, false)
    return {
      date,
      isToday,
      // Part-time tự chọn ca nên không có "nửa ngày": làm ca nào cũng là có làm.
      kind: kind === 'half' ? 'worked' : kind,
      shifts,
      dayOff,
      dayOffNote: null,
      offsiteFrom: null,
      offsiteTo: null,
      offsiteOnlineFrom: null,
      leavePart: null,
      noLunch: false,
      workedMinutes: day ? offline + online : null,
      workdays: null,
      offlineMinutes: offline,
      onlineMinutes: online,
      overtime: 0,
      record,
      lateCount: shifts.filter((s) => s.lateMinutes > 0).length,
      earlyCount: shifts.filter((s) => s.earlyMinutes > 0).length,
      missingCount: shifts.filter((s) => s.missing).length,
      unpunched: false,
    }
  })
}

/**
 * Ngày cần chú ý: có đi muộn, về sớm hoặc thiếu giờ vào, ra.
 * Ca không làm (không có cả giờ vào lẫn giờ ra) và ngày thường không chấm công không tính vào đây: có thể là ngày phép, lễ do quản lý nhập mà API chưa trả theo từng ngày,
 * nên chỉ hiện trung tính để không báo động nhầm.
 */
export function needsAttention(day: LedgerDay): boolean {
  return day.lateCount > 0 || day.earlyCount > 0 || day.missingCount > 0
}

/** Bộ lọc ngày, mở từ các chỉ số ở thẻ tổng công ("Xem ngày tăng ca", "Xem ngày cần chú ý"...). */
export type LedgerFilter = 'all' | 'attention' | 'overtime' | 'online'

export function filterDays(days: LedgerDay[], filter: LedgerFilter): LedgerDay[] {
  if (filter === 'attention') return days.filter(needsAttention)
  if (filter === 'overtime') return days.filter((d) => d.overtime > 0)
  if (filter === 'online') return days.filter((d) => d.onlineMinutes > 0)
  return days
}

/** Số ngày của từng bộ lọc trên bảng theo ngày. */
export function ledgerCounts(days: LedgerDay[]) {
  return {
    attention: days.filter(needsAttention).length,
    unpunched: days.filter((d) => d.unpunched).length,
    overtime: days.filter((d) => d.overtime > 0).length,
    online: days.filter((d) => d.onlineMinutes > 0).length,
  }
}

/** Câu nhắc trong hộp xác nhận khi còn ngày cần chú ý. */
export function attentionNote(attention: number): string {
  return attention > 0 ? `Còn ${attention} ngày cần chú ý (đi muộn, về sớm hoặc thiếu giờ vào, ra). ` : ''
}
