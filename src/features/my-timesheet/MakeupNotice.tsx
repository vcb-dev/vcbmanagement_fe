import { ArrowRightLeft } from 'lucide-react'
import { isSaturday } from '@/features/attendance/saturday-hours'
import { formatDate, formatDayMonth, formatMonth, weekdayShort } from '@/lib/format'

/** Ngày ở tháng khác thì ghi cả năm. */
const dateIn = (ymd: string, month: string) => (ymd.startsWith(month) ? formatDayMonth(ymd) : formatDate(ymd))

/**
 * Chủ nhật làm bù chạm tới tháng đang xem (lịch ngày nghỉ của công ty): công của Chủ nhật làm bù tính vào tháng của ngày
 * được bù. Chủ nhật tháng này bù cho ngày tháng khác thì lịch vẫn hiện giờ chấm của Chủ nhật đó nhưng công không vào tháng
 * này; Chủ nhật tháng khác bù cho ngày tháng này thì công của nó vào tháng này. Không có thì không hiện.
 * `saturdayEnd`: giờ về thứ 7 của bộ phận, Chủ nhật làm bù cho thứ 7 cũng về theo giờ này.
 */
export function MakeupNotice({
  month,
  makeups,
  saturdayEnd,
}: {
  month: string
  makeups: readonly { date: string; makeupFor: string }[] | undefined
  saturdayEnd?: string | null
}) {
  if (!makeups?.length) return null
  return (
    <ul aria-label="Chủ nhật làm bù" className="space-y-1 rounded-lg bg-muted/50 px-3 py-2 text-[13px] leading-5">
      {makeups.map((m) => {
        const sunday = dateIn(m.date, month)
        const target = `${weekdayShort(m.makeupFor)} ${dateIn(m.makeupFor, month)}`
        const text = !m.date.startsWith(month)
          ? `công Chủ nhật đó (hoặc phép, nếu nghỉ) tính vào tháng này (${target} là ngày nghỉ bù).`
          : !m.makeupFor.startsWith(month)
            ? `công ngày này (hoặc phép, nếu nghỉ) tính vào ${formatMonth(m.makeupFor.slice(0, 7)).toLowerCase()}, không tính vào tháng này.`
            : `${target} là ngày nghỉ bù.`
        return (
          <li key={m.date} className="flex items-start gap-2">
            <ArrowRightLeft aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0">
              <b className="font-medium">
                Chủ nhật {sunday} làm bù cho {target}
              </b>
              <span className="text-muted-foreground">
                : {text}
                {saturdayEnd && isSaturday(m.makeupFor) && ` Về lúc ${saturdayEnd} như thứ 7.`}
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
