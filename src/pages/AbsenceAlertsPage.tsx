import { BellRing, Check, CheckCheck, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Loader2 } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ALERT_SHIFT_LABEL, type AbsenceAlert } from '@/features/absence-alerts/absence-alerts.types'
import { useAbsenceAlertSummary, useAbsenceAlerts, useAcknowledgeAlerts } from '@/features/absence-alerts/use-absence-alerts'
import { PushSettingsCard } from '@/features/notifications/PushSettingsCard'
import { getApiErrorMessage } from '@/lib/api-client'
import { formatTime, formatWorkDate, shiftYmd, todayYmd } from '@/lib/format'
import { displayName } from '@/lib/user-display'
import { cn } from '@/lib/utils'

const YMD = /^\d{4}-\d{2}-\d{2}$/

function AlertItem({
  alert: a,
  showManager,
  onAcknowledge,
  acknowledging,
}: {
  alert: AbsenceAlert
  showManager: boolean
  onAcknowledge: () => void
  acknowledging: boolean
}) {
  const late = a.punchedAt ? Math.round((new Date(a.punchedAt).getTime() - new Date(a.dueAt).getTime()) / 60_000) : null
  return (
    <li
      className={cn(
        'flex flex-col gap-2 px-(--card-spacing) py-3 sm:flex-row sm:items-center sm:gap-4',
        !a.acknowledgedAt && !a.punchedAt && 'bg-amber-500/5',
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium">{displayName(a.person)}</span>
          <Badge variant="secondary">{ALERT_SHIFT_LABEL[a.shift]}</Badge>
          {a.person.department && <span className="text-[13px] text-muted-foreground">{a.person.department}</span>}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          Phải có mặt {formatTime(a.dueAt)} · báo lúc {formatTime(a.alertedAt)}
          {a.notifiedCount > 1 && ` · đã báo ${a.notifiedCount} lần, lần cuối ${formatTime(a.lastNotifiedAt)}`} ·{' '}
          {a.deliveredCount > 0 ? `đã tới ${a.deliveredCount} lượt thiết bị` : 'chưa tới thiết bị nào'}
        </p>
        {showManager && (
          <p className="text-xs text-muted-foreground">
            {a.manager ? `Người quản lý: ${displayName(a.manager)}` : 'Chưa có người quản lý, đã gửi HR và admin'}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-1.5 text-sm sm:items-end sm:text-right">
        {a.punchedAt ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-4" />
            Đã chấm {formatTime(a.punchedAt)}
            {late !== null && late > 0 && <span className="text-muted-foreground">(muộn {late} phút)</span>}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
            <CircleAlert className="size-4" />
            Vẫn chưa chấm công
          </span>
        )}
        {a.acknowledgedAt ? (
          <span className="text-xs text-muted-foreground">
            Đã xác nhận {formatTime(a.acknowledgedAt)}
            {a.acknowledgedBy && ` · ${displayName(a.acknowledgedBy)}`}
          </span>
        ) : (
          <Button size="sm" variant="outline" className="w-fit pointer-coarse:h-10" onClick={onAcknowledge} disabled={acknowledging}>
            {acknowledging ? <Loader2 className="animate-spin" /> : <Check />}
            Xác nhận
          </Button>
        )}
      </div>
    </li>
  )
}

export function AbsenceAlertsPage() {
  const [params, setParams] = useSearchParams()
  const today = todayYmd()
  const raw = params.get('date')
  const date = raw && YMD.test(raw) ? raw : today
  const isToday = date === today
  const { data, isPending, isError, error, refetch } = useAbsenceAlerts(date, isToday)
  const { data: summary } = useAbsenceAlertSummary()
  const acknowledge = useAcknowledgeAlerts(date)
  const setDate = (next: string) => setParams(next === today ? {} : { date: next }, { replace: true })

  const items = data?.items ?? []
  const waiting = items.filter((a) => !a.punchedAt).length
  const unacknowledged = items.filter((a) => !a.acknowledgedAt).length

  return (
    <PageContainer>
      <PageHeader
        title="Cảnh báo chấm công"
        description="Nhân sự quá 10 phút từ giờ vào ca mà chưa chấm công, chưa có đơn nghỉ phép / đi muộn / làm ngoài văn phòng. Chưa xác nhận thì nhắc lại mỗi 10 phút, tới khi nhân sự chấm công hoặc hết ca."
        hideTitleOnPhone
        actions={
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="pointer-coarse:size-10" onClick={() => setDate(shiftYmd(date, -1))} aria-label="Ngày trước">
              <ChevronLeft />
            </Button>
            <Input
              type="date"
              value={date}
              max={today}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Chọn ngày"
              className="w-40 pointer-coarse:h-10"
            />
            <Button
              variant="outline"
              size="icon"
              className="pointer-coarse:size-10"
              onClick={() => setDate(shiftYmd(date, 1))}
              disabled={isToday}
              aria-label="Ngày sau"
            >
              <ChevronRight />
            </Button>
            {!isToday && (
              <Button variant="ghost" size="sm" className="pointer-coarse:h-10" onClick={() => setDate(today)}>
                Hôm nay
              </Button>
            )}
          </div>
        }
      />

      <PushSettingsCard />

      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold capitalize">{formatWorkDate(date, { long: true })}</h3>
            {items.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs text-muted-foreground tabular-nums" role="status">
                  {items.length} cảnh báo{waiting > 0 && `, ${waiting} người vẫn chưa chấm công`}
                  {unacknowledged > 0 && `, ${unacknowledged} chưa xác nhận`}
                </p>
                {unacknowledged > 0 && (
                  <Button size="sm" className="pointer-coarse:h-10" onClick={() => acknowledge.mutate(undefined)} disabled={acknowledge.isPending}>
                    {acknowledge.isPending && !acknowledge.variables ? <Loader2 className="animate-spin" /> : <CheckCheck />}
                    Xác nhận tất cả
                  </Button>
                )}
              </div>
            )}
          </div>

          {isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : isError ? (
            <p className="py-8 text-center text-sm text-destructive">
              {getApiErrorMessage(error)}{' '}
              <button type="button" className="underline" onClick={() => void refetch()}>
                Thử lại
              </button>
            </p>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <BellRing className="size-8 text-muted-foreground/60" />
              <p className="max-w-md text-sm text-muted-foreground">
                {summary && !summary.seesAll && summary.managedCount === 0
                  ? 'Bạn chưa là người quản lý của nhân sự nào, nên không có cảnh báo.'
                  : 'Không có cảnh báo nào trong ngày này.'}
              </p>
            </div>
          ) : (
            <ul
              aria-label="Danh sách cảnh báo"
              className={cn('-mx-(--card-spacing) divide-y divide-border/70 border-y border-border/70')}
            >
              {items.map((a) => (
                <AlertItem
                  key={a.id}
                  alert={a}
                  showManager={data.seesAll}
                  onAcknowledge={() => acknowledge.mutate(a.id)}
                  acknowledging={acknowledge.isPending && acknowledge.variables === a.id}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  )
}
