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
  note: string | null
}

export interface WorkCalendar {
  month: string
  /** Tháng đã qua: đổi lịch thì bản chốt đã xác nhận mà đổi số sẽ về chờ xác nhận. */
  monthEnded: boolean
  /** Số ngày đi làm của tháng. */
  standardWorkdays: number
  dayOffCount: number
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

/** Trạng thái đang sửa của một ngày (chưa lưu). `holiday` chỉ có nghĩa khi `dayOff` (xem `isHoliday`). */
export interface DraftDay {
  dayOff: boolean
  holiday: boolean
  note: string
}

export type Draft = Record<string, DraftDay>

/** Ngày lễ chính theo bản nháp: phải là ngày nghỉ. */
export const isHoliday = (edit: DraftDay) => edit.dayOff && edit.holiday

const savedOf = (d: CalendarDay): DraftDay => ({ dayOff: d.dayOff, holiday: !!d.holiday, note: d.note ?? '' })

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
  return edit.dayOff !== day.dayOff || isHoliday(edit) !== !!day.holiday || edit.note.trim() !== (day.note ?? '')
}

/** Bản nháp khác số đang lưu. */
export function isDirty(calendar: WorkCalendar, draft: Draft): boolean {
  return calendar.days.some((d) => isChanged(d, draft))
}

/** Bản nháp đưa cả tháng về mặc định: Chủ nhật nghỉ, các ngày khác đi làm, không ngày lễ, không ghi chú. */
export function defaultDraft(calendar: WorkCalendar): Draft {
  return Object.fromEntries(calendar.days.map((d) => [d.date, { dayOff: isDefaultDayOff(d), holiday: false, note: '' }]))
}

/** Tháng đang lưu có ngày khác mặc định, ngày lễ chính hoặc có ghi chú. */
export const hasCustomDays = (calendar: WorkCalendar) => calendar.days.some((d) => d.custom || !!d.holiday || !!d.note)

/** "Chủ nhật", "Thứ Hai"… theo `weekday` (0 = Chủ nhật). */
export const WEEKDAY_NAME = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

/** Gạch chéo nhạt cho ngày nghỉ: đọc ra "không đi làm" ngay cả khi không đọc chữ, và không giống ô bị khoá. */
export const OFF_HATCH: CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(135deg, color-mix(in oklab, var(--foreground) 7%, transparent) 0 1px, transparent 1px 7px)',
}
