import type { CSSProperties } from 'react'

/** Một ngày trong lịch ngày nghỉ của tháng (chung toàn công ty). */
export interface CalendarDay {
  /** "YYYY-MM-DD" */
  date: string
  /** 0 = Chủ nhật, 1 = Thứ Hai … 6 = Thứ Bảy. */
  weekday: number
  dayOff: boolean
  /** Khác mặc định: Chủ nhật đi làm, hoặc ngày thường nghỉ. */
  custom: boolean
  /**
   * Ngày lễ chính (01/01, Tết, 30/4…), luôn là ngày nghỉ: Kinh doanh cũng nghỉ nên công chuẩn Kinh doanh trừ ngày này.
   * Ngày nghỉ bù quanh ngày lễ thì không đánh dấu. Máy chủ bản cũ không gửi.
   */
  holiday?: boolean
  /**
   * Chủ nhật làm bù: ngày nghỉ được bù ("YYYY-MM-DD", tháng bất kỳ); công của Chủ nhật này tính vào tháng của ngày đó.
   * Máy chủ bản cũ không gửi.
   */
  makeupFor?: string | null
  /** Ngày nghỉ bù: Chủ nhật làm bù cho ngày này ("YYYY-MM-DD", có thể ở tháng khác). Máy chủ bản cũ không gửi. */
  makeupBy?: string | null
  note: string | null
}

export interface WorkCalendar {
  month: string
  /** Tháng đã qua: đổi lịch thì bản chốt đã xác nhận mà đổi số sẽ về chờ xác nhận. */
  monthEnded: boolean
  /** Công chuẩn: số ngày đi làm, trừ Chủ nhật làm bù tính vào tháng khác, cộng Chủ nhật tháng khác làm bù cho tháng này. */
  standardWorkdays: number
  dayOffCount: number
  /** Chủ nhật làm bù trong tháng mà công tính vào tháng khác. Máy chủ bản cũ không gửi. */
  outgoingMakeups?: string[]
  /** Chủ nhật làm bù ở tháng khác mà công tính vào tháng này. Máy chủ bản cũ không gửi. */
  incomingMakeups?: string[]
  /** Mọi Chủ nhật làm bù ở tháng khác (Chủ nhật → ngày được bù), để báo ngay ngày đã có Chủ nhật bù. */
  otherMakeups?: { date: string; makeupFor: string }[]
  /** Công chuẩn Kinh doanh: số ngày trong tháng − `salesDaysOff` − số ngày lễ chính. Máy chủ bản cũ không gửi. */
  salesStandardWorkdays?: number
  /** Số ngày Kinh doanh được nghỉ mỗi tháng (4). */
  salesDaysOff?: number
  holidayCount?: number
  days: CalendarDay[]
}

/** Ngày gửi lên khi lưu: chỉ ngày khác mặc định, ngày lễ chính hoặc có ghi chú; ngày không gửi trở về mặc định. */
export interface CalendarDayInput {
  date: string
  dayOff: boolean
  /** Chỉ gửi khi là ngày lễ chính, để máy chủ bản cũ (chưa biết trường này) vẫn lưu được lịch không có ngày lễ. */
  holiday?: true
  /** Chỉ gửi khi là Chủ nhật làm bù: ngày nghỉ được bù. */
  makeupFor?: string
  note: string | null
}

/** Kinh doanh đi làm cả Chủ nhật, mỗi tháng được nghỉ 4 ngày bất kỳ (máy chủ báo ở `salesDaysOff`). */
export const SALES_DAYS_OFF = 4

/** Công chuẩn Kinh doanh: số ngày trong tháng − số ngày được nghỉ − số ngày lễ chính. */
export function salesStandardOf(calendar: Pick<WorkCalendar, 'days' | 'salesDaysOff'>, holidays: number): number {
  return Math.max(0, calendar.days.length - (calendar.salesDaysOff ?? SALES_DAYS_OFF) - holidays)
}

/** Mặc định khi chưa cấu hình: Chủ nhật nghỉ, các ngày khác đi làm. */
export const isDefaultDayOff = (day: Pick<CalendarDay, 'weekday'>) => day.weekday === 0

/**
 * Trạng thái đang sửa của một ngày (chưa lưu). `holiday` chỉ có nghĩa khi `dayOff` (xem `isHoliday`); `makeupFor` chỉ có
 * nghĩa với Chủ nhật đi làm (xem `makeupOf`), "" = chưa chọn ngày được bù.
 * `dayOff` là trạng thái riêng của ngày; ngày được một Chủ nhật làm bù thì luôn nghỉ (nghỉ bù), xem `MakeupLinks`.
 */
export interface DraftDay {
  dayOff: boolean
  holiday: boolean
  note: string
  makeupFor: string
}

export type Draft = Record<string, DraftDay>

/** Ngày lễ chính theo bản nháp: phải là ngày nghỉ. */
export const isHoliday = (edit: DraftDay) => edit.dayOff && edit.holiday

/** Chủ nhật đi làm theo bản nháp: là ngày làm bù cho một ngày nghỉ khác. */
export const isWorkingSunday = (day: Pick<CalendarDay, 'weekday'>, edit: DraftDay) => isDefaultDayOff(day) && !edit.dayOff

/** Ngày được bù của Chủ nhật đi làm theo bản nháp; "" khi không phải Chủ nhật đi làm hoặc chưa chọn. */
export const makeupOf = (day: Pick<CalendarDay, 'weekday'>, edit: DraftDay) => (isWorkingSunday(day, edit) ? edit.makeupFor : '')

const savedOf = (d: CalendarDay): DraftDay => ({
  dayOff: d.dayOff && !d.makeupBy,
  holiday: !!d.holiday,
  note: d.note ?? '',
  makeupFor: d.makeupFor ?? '',
})

export function draftOf(calendar: WorkCalendar): Draft {
  return Object.fromEntries(calendar.days.map((d) => [d.date, savedOf(d)]))
}

/** Các ngày cần lưu của bản nháp. */
export function draftInput(calendar: WorkCalendar, draft: Draft): CalendarDayInput[] {
  return calendar.days
    .map((d) => ({ day: d, edit: draft[d.date] ?? savedOf(d) }))
    .filter(({ day, edit }) => edit.dayOff !== isDefaultDayOff(day) || isHoliday(edit) || edit.note.trim() !== '')
    .map(({ day, edit }) => ({
      date: day.date,
      dayOff: edit.dayOff,
      ...(isHoliday(edit) ? { holiday: true as const } : {}),
      ...(makeupOf(day, edit) ? { makeupFor: edit.makeupFor } : {}),
      note: edit.note.trim() || null,
    }))
}

/** Trạng thái đang sửa của một ngày (bản nháp nếu có, không thì số đang lưu). */
export function editOf(day: CalendarDay, draft: Draft): DraftDay {
  return draft[day.date] ?? savedOf(day)
}

/** Ngày trong bản nháp khác số đang lưu. */
export function isChanged(day: CalendarDay, draft: Draft): boolean {
  const edit = editOf(day, draft)
  const saved = savedOf(day)
  return (
    edit.dayOff !== saved.dayOff ||
    isHoliday(edit) !== !!day.holiday ||
    edit.note.trim() !== (day.note ?? '') ||
    makeupOf(day, edit) !== makeupOf(day, saved)
  )
}

/** Bản nháp khác số đang lưu. */
export function isDirty(calendar: WorkCalendar, draft: Draft): boolean {
  return calendar.days.some((d) => isChanged(d, draft))
}

/** Bản nháp đưa cả tháng về mặc định: Chủ nhật nghỉ, các ngày khác đi làm, không ngày lễ, không ghi chú, không làm bù. */
export function defaultDraft(calendar: WorkCalendar): Draft {
  return Object.fromEntries(
    calendar.days.map((d) => [d.date, { dayOff: isDefaultDayOff(d), holiday: false, note: '', makeupFor: '' }]),
  )
}

/** Tháng đang lưu có ngày khác mặc định, ngày lễ chính hoặc có ghi chú. */
export const hasCustomDays = (calendar: WorkCalendar) => calendar.days.some((d) => d.custom || !!d.holiday || !!d.note)

/**
 * Liên kết làm bù chạm tới tháng đang sửa, theo bản nháp: `byTarget` ngày được bù → Chủ nhật làm bù (gồm Chủ nhật tháng
 * này theo bản nháp và Chủ nhật tháng khác đã lưu, không sửa ở đây), `incoming` Chủ nhật tháng khác có công tính vào
 * tháng này, `outgoing` Chủ nhật tháng này bù cho ngày tháng khác (công tính vào tháng đó).
 */
export interface MakeupLinks {
  byTarget: Map<string, string>
  incoming: string[]
  outgoing: string[]
}

export function makeupLinks(calendar: WorkCalendar, draft: Draft): MakeupLinks {
  const byTarget = new Map<string, string>()
  const outgoing: string[] = []
  const incoming: string[] = []
  for (const d of calendar.days) {
    if (d.makeupBy && !d.makeupBy.startsWith(calendar.month)) {
      byTarget.set(d.date, d.makeupBy)
      incoming.push(d.makeupBy)
    }
  }
  for (const d of calendar.days) {
    const target = makeupOf(d, editOf(d, draft))
    if (!target) continue
    byTarget.set(target, d.date)
    if (!target.startsWith(calendar.month)) outgoing.push(d.date)
  }
  return { byTarget, incoming, outgoing }
}

/** Ngày nghỉ theo bản nháp: nghỉ theo trạng thái riêng, hoặc là ngày nghỉ bù. */
export const isOffIn = (day: CalendarDay, edit: DraftDay, links: MakeupLinks) => edit.dayOff || links.byTarget.has(day.date)

const weekdayOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay()

/**
 * Lý do không chọn được `target` làm ngày được bù của Chủ nhật `sunday` (null khi chọn được): không phải Chủ nhật, không
 * phải ngày lễ chính của tháng này, chưa có Chủ nhật khác bù (Chủ nhật tháng này theo bản nháp, tháng khác theo
 * `otherMakeups`). Ngày lễ chính ở tháng khác thì máy chủ báo khi lưu.
 */
export function makeupTargetError(
  calendar: WorkCalendar,
  draft: Draft,
  links: MakeupLinks,
  sunday: string,
  target: string,
): string | null {
  if (!target) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(target) || Number.isNaN(weekdayOf(target))) return 'Ngày không hợp lệ'
  if (weekdayOf(target) === 0) return 'Ngày được bù không được là Chủ nhật'
  const day = calendar.days.find((d) => d.date === target)
  if (day && isHoliday(editOf(day, draft))) return 'Ngày lễ chính đã là ngày nghỉ, không cần làm bù'
  const inMonth = links.byTarget.get(target)
  const other = calendar.otherMakeups?.find((o) => o.makeupFor === target && !o.date.startsWith(`${calendar.month}-`))
  const by = inMonth && inMonth !== sunday ? inMonth : other?.date
  if (by) return `Chủ nhật ${by.slice(8)}/${by.slice(5, 7)}/${by.slice(0, 4)} đã làm bù cho ngày này`
  return null
}

/** "Chủ nhật", "Thứ Hai"… theo `weekday` (0 = Chủ nhật). */
export const WEEKDAY_NAME = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

/** Gạch chéo nhạt cho ngày nghỉ: đọc ra "không đi làm" ngay cả khi không đọc chữ, và không giống ô bị khoá. */
export const OFF_HATCH: CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(135deg, color-mix(in oklab, var(--foreground) 7%, transparent) 0 1px, transparent 1px 7px)',
}
