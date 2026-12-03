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
  note: string | null
}

export interface WorkCalendar {
  month: string
  /** Tháng đã qua: đổi lịch thì bản chốt đã xác nhận mà đổi số sẽ về chờ xác nhận. */
  monthEnded: boolean
  /** Số ngày đi làm của tháng. */
  standardWorkdays: number
  dayOffCount: number
  days: CalendarDay[]
}

/** Ngày gửi lên khi lưu: chỉ ngày khác mặc định hoặc có ghi chú, ngày không gửi trở về mặc định. */
export interface CalendarDayInput {
  date: string
  dayOff: boolean
  note: string | null
}

/** Mặc định khi chưa cấu hình: Chủ nhật nghỉ, các ngày khác đi làm. */
export const isDefaultDayOff = (day: Pick<CalendarDay, 'weekday'>) => day.weekday === 0

/** Trạng thái đang sửa của một ngày (chưa lưu). */
export interface DraftDay {
  dayOff: boolean
  note: string
}

export type Draft = Record<string, DraftDay>

export function draftOf(calendar: WorkCalendar): Draft {
  return Object.fromEntries(calendar.days.map((d) => [d.date, { dayOff: d.dayOff, note: d.note ?? '' }]))
}

/** Các ngày cần lưu của bản nháp. */
export function draftInput(calendar: WorkCalendar, draft: Draft): CalendarDayInput[] {
  return calendar.days
    .map((d) => ({ day: d, edit: draft[d.date] ?? { dayOff: d.dayOff, note: d.note ?? '' } }))
    .filter(({ day, edit }) => edit.dayOff !== isDefaultDayOff(day) || edit.note.trim() !== '')
    .map(({ day, edit }) => ({ date: day.date, dayOff: edit.dayOff, note: edit.note.trim() || null }))
}

/** Bản nháp khác số đang lưu. */
export function isDirty(calendar: WorkCalendar, draft: Draft): boolean {
  return calendar.days.some((d) => {
    const edit = draft[d.date]
    return !!edit && (edit.dayOff !== d.dayOff || edit.note.trim() !== (d.note ?? ''))
  })
}

/** Trạng thái đang sửa của một ngày (bản nháp nếu có, không thì số đang lưu). */
export function editOf(day: CalendarDay, draft: Draft): DraftDay {
  return draft[day.date] ?? { dayOff: day.dayOff, note: day.note ?? '' }
}

/** Ngày trong bản nháp khác số đang lưu. */
export function isChanged(day: CalendarDay, draft: Draft): boolean {
  const edit = editOf(day, draft)
  return edit.dayOff !== day.dayOff || edit.note.trim() !== (day.note ?? '')
}

/** Bản nháp đưa cả tháng về mặc định: Chủ nhật nghỉ, các ngày khác đi làm, không ghi chú. */
export function defaultDraft(calendar: WorkCalendar): Draft {
  return Object.fromEntries(calendar.days.map((d) => [d.date, { dayOff: isDefaultDayOff(d), note: '' }]))
}

/** Tháng đang lưu có ngày khác mặc định hoặc có ghi chú. */
export const hasCustomDays = (calendar: WorkCalendar) => calendar.days.some((d) => d.custom || !!d.note)

/** "Chủ nhật", "Thứ Hai"… theo `weekday` (0 = Chủ nhật). */
export const WEEKDAY_NAME = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

/** Gạch chéo nhạt cho ngày nghỉ: đọc ra "không đi làm" ngay cả khi không đọc chữ, và không giống ô bị khoá. */
export const OFF_HATCH: CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(135deg, color-mix(in oklab, var(--foreground) 7%, transparent) 0 1px, transparent 1px 7px)',
}
