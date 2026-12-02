import { ClockPlus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { FullTimeSummary } from './my-timesheet.types'

const num = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })

/** Luật ngắn gọn một dòng; đầy đủ ở `title` của thẻ. */
const RULE = '0,25 công mỗi ca · tính khi đủ công chuẩn · không cộng vào tổng công'
const RULE_FULL =
  'Mỗi ca làm vào Chủ nhật nghỉ được 0,25 công tăng ca, tính khi tổng công tháng (gồm cả Chủ nhật) đủ công chuẩn. Không cộng vào tổng công.'

/**
 * Tăng ca Chủ nhật (công) của Kinh doanh trên Công của tôi. Ngoài số đã được tính, thẻ nói rõ vì sao chưa có:
 * giữa tháng chưa đủ công chuẩn thì hiện số sẽ được cùng nhãn "Chờ đủ công chuẩn"; tháng đã qua mà không đủ thì ghi rõ
 * không được tính. Không cộng vào tổng công.
 */
export function SundayOvertimeCard({
  summary,
  monthEnded,
  className,
}: {
  summary: FullTimeSummary
  /** Tháng đang xem đã kết thúc: chưa đủ công chuẩn là không được tính nữa, không còn "chờ". */
  monthEnded: boolean
  className?: string
}) {
  const status = summary.sundayOvertime!
  const credited = summary.sundayOvertimeWorkdays
  const progress = `tổng công ${num(summary.totalWorkdays)}/${num(summary.standardWorkdays)}`
  const shiftText = `${status.shifts} ca vào Chủ nhật nghỉ`

  let value: number
  let detail: string
  let pending = false
  if (status.shifts === 0 && credited === 0) {
    value = 0
    detail = monthEnded ? 'Tháng này không làm Chủ nhật nghỉ' : 'Tháng này chưa làm Chủ nhật nghỉ'
  } else if (status.reachedStandard || credited > 0) {
    value = credited || status.potentialWorkdays
    detail = `${shiftText} · đã đủ công chuẩn`
  } else if (monthEnded) {
    value = 0
    detail = `Không đủ công chuẩn (${progress}) nên ${status.shifts} ca Chủ nhật không được tính`
  } else {
    value = status.potentialWorkdays
    pending = true
    detail = `${shiftText} · ${progress}`
  }

  return (
    <section
      aria-label="Tăng ca Chủ nhật"
      title={RULE_FULL}
      className={cn('flex items-start gap-3 rounded-xl bg-card px-3.5 py-3 ring-1 ring-foreground/15', className)}
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
        <ClockPlus className="size-4.5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <p className="text-xs font-medium text-muted-foreground">Tăng ca Chủ nhật</p>
          {pending && (
            <span className="rounded bg-amber-500/12 px-1.5 text-[11px] leading-4 font-medium text-amber-800 dark:text-amber-300">
              Chờ đủ công chuẩn
            </span>
          )}
        </div>
        <p
          className={cn(
            'text-lg leading-7 font-semibold tabular-nums',
            value > 0 && !pending ? 'text-violet-700 dark:text-violet-400' : pending ? 'text-foreground/70' : 'text-muted-foreground',
          )}
        >
          {num(value)} công
        </p>
        <p className="text-xs leading-4 text-muted-foreground tabular-nums">{detail}</p>
        <p className="mt-1 text-[11px] leading-4 text-muted-foreground/80">{RULE}</p>
      </div>
    </section>
  )
}
