/**
 * Giờ về thứ 7 của bộ phận (`saturdayEnd`, cấu hình ở màn Bộ phận), cùng luật với BE (`endsLikeSaturday`, `scheduleOnDay`):
 * áp dụng cho thứ 7 và Chủ nhật làm bù cho thứ 7.
 */

const weekday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay()

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export const isSaturday = (ymd: string) => weekday(ymd) === 6

/** `makeups`: Chủ nhật làm bù của người này và ngày được bù (rỗng với Kinh doanh, part-time: không theo làm bù). */
export function endsLikeSaturday(ymd: string, makeups: readonly { date: string; makeupFor: string }[] = []): boolean {
  return isSaturday(makeups.find((m) => m.date === ymd)?.makeupFor ?? ymd)
}

/** Lịch ca của một ngày: ngày theo giờ thứ 7 thì ca chiều hết lúc `saturdayEnd`. */
export function scheduleOnDay<T extends { afternoonStart: string; afternoonEnd: string; saturdayEnd?: string | null }>(
  schedule: T,
  saturday: boolean,
): T {
  const end = schedule.saturdayEnd
  if (!saturday || !end || toMinutes(end) <= toMinutes(schedule.afternoonStart)) return schedule
  return { ...schedule, afternoonEnd: end }
}
