import { Info } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { LATE_EXCUSE_MINUTES } from './leave-request-format'
import { useLateQuota } from './use-leave-requests'

/**
 * Quỹ phút đi muộn có phép còn lại của người gửi trong tháng của ngày trên đơn, hiện ở form xin đi muộn.
 * `requested`: số phút đang nhập trên form, để báo khi xin nhiều hơn phần quỹ còn lại.
 * `editing`: đơn đi muộn đang chờ mà form đang sửa, để không đếm chính nó vào các đơn chờ khác.
 */
export function LateQuotaCard({
  date,
  requested,
  editing,
}: {
  date: string
  requested: number
  editing?: { date: string; minutes: number }
}) {
  const month = date.slice(0, 7)
  const { data, isPending, isError } = useLateQuota(month, true)
  const [year, mon] = month.split('-')
  const monthLabel = mon && year ? `tháng ${mon}/${year}` : 'tháng này'

  if (isError) {
    return (
      <p className="flex gap-1.5 rounded-md bg-amber-50 px-2.5 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <Info className="mt-px size-3.5 shrink-0" />
        <span>
          Mỗi tháng bạn có {LATE_EXCUSE_MINUTES} phút đi muộn có phép. Chưa tải được số phút còn lại, thử mở lại form sau.
        </span>
      </p>
    )
  }

  const quota = data?.quota ?? LATE_EXCUSE_MINUTES
  const left = data?.left ?? 0
  const counted = !!editing && editing.date.slice(0, 7) === month
  const pendingCount = (data?.pendingCount ?? 0) - (counted ? 1 : 0)
  const pendingMinutes = (data?.pendingMinutes ?? 0) - (counted ? editing.minutes : 0)
  const tone = left === 0 ? 'empty' : left < requested ? 'short' : 'ok'

  return (
    <div className="space-y-2 rounded-lg border bg-muted/30 p-3" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium">Phút đi muộn có phép · {monthLabel}</span>
        {isPending ? (
          <Skeleton className="h-5 w-24" />
        ) : (
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            Còn{' '}
            <b
              className={cn(
                'text-base font-semibold text-foreground',
                tone === 'empty' && 'text-rose-600 dark:text-rose-400',
                tone === 'short' && 'text-amber-600 dark:text-amber-400',
              )}
            >
              {left}
            </b>{' '}
            / {quota} phút
          </span>
        )}
      </div>
      <Progress
        value={isPending ? 0 : (left / quota) * 100}
        aria-label={`Còn ${left} trên ${quota} phút đi muộn có phép`}
        className={cn(
          'h-1.5',
          tone === 'empty' && '[&_[data-slot=progress-indicator]]:bg-rose-500',
          tone === 'short' && '[&_[data-slot=progress-indicator]]:bg-amber-500',
        )}
      />
      {data && (
        <p className="text-xs text-muted-foreground tabular-nums">
          Đã dùng {data.used} phút
          {pendingCount > 0 && ` · ${pendingCount} đơn ${counted ? 'khác ' : ''}đang chờ duyệt (xin ${pendingMinutes} phút, chưa trừ vào quỹ)`}
        </p>
      )}
      {data && tone !== 'ok' && (
        <p
          className={cn(
            'flex gap-1.5 rounded-md px-2.5 py-2 text-xs',
            tone === 'empty'
              ? 'bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
              : 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200',
          )}
        >
          <Info className="mt-px size-3.5 shrink-0" />
          <span>
            {tone === 'empty'
              ? `Đã hết phút có phép của ${monthLabel}. Đơn vẫn gửi được, nhưng đi muộn vẫn tính như bình thường.`
              : `Bạn xin ${requested} phút nhưng chỉ còn ${left} phút có phép. Phần muộn vượt quá vẫn tính là đi muộn.`}
          </span>
        </p>
      )}
      <p className="text-[11px] leading-snug text-muted-foreground">
        Đơn được duyệt thì số phút muộn thực tế của ca đó được trừ vào quỹ {quota} phút của tháng và không tính là đi muộn.
        Quỹ không cộng dồn sang tháng sau.
      </p>
    </div>
  )
}
