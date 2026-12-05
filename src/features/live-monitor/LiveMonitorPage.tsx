import { Check, CircleAlert, Clock, Radio, Search, UserCheck, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { MonthNav } from '@/components/month-nav'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { PaginationBar } from '@/components/pagination-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatDate, formatDuration, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { getApiErrorMessage } from '@/lib/api-client'
import { NO_SCROLLBAR } from '@/lib/scroll'
import type { LiveMonitorRow } from './live-monitor.types'
import { useLiveMonitor, useLiveReview } from './use-live-monitor'

const SHIFT_LABEL: Record<string, string> = { morning: 'Sáng', afternoon: 'Chiều', evening: 'Tối' }
const SHIFT_COLOR: Record<string, string> = {
  morning: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  afternoon: 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  evening: 'bg-violet-500/15 text-violet-700 dark:text-violet-400',
}

type StatusTab = 'all' | 'flagged' | 'reviewed'
const PAGE_SIZE = 10

const currentMonth = () => new Date().toISOString().slice(0, 7)

export function LiveMonitorPage() {
  const [month, setMonth] = useState(currentMonth)
  const [tab, setTab] = useState<StatusTab>('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const query = useLiveMonitor(month)
  const review = useLiveReview()

  const rows = query.data?.rows ?? []

  const counts = useMemo(() => {
    const flagged = rows.filter((r) => r.flagged && !r.review).length
    const reviewed = rows.filter((r) => !!r.review).length
    return { all: rows.length, flagged, reviewed }
  }, [rows])

  const filtered = useMemo(() => {
    let list = rows
    if (tab === 'flagged') list = list.filter((r) => r.flagged && !r.review)
    if (tab === 'reviewed') list = list.filter((r) => !!r.review)
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      list = list.filter((r) => r.fullName?.toLowerCase().includes(q))
    }
    return list
  }, [rows, tab, search])

  const byDate = useMemo(() => {
    const map = new Map<string, LiveMonitorRow[]>()
    for (const r of filtered) {
      const list = map.get(r.workDate) ?? []
      list.push(r)
      map.set(r.workDate, list)
    }
    return map
  }, [filtered])

  const allDates = useMemo(() => [...byDate.keys()].sort().reverse(), [byDate])
  const pageCount = Math.max(1, Math.ceil(allDates.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const dates = allDates.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <PageContainer>
      <PageHeader
        title="Theo dõi Livestream"
        description="Ca về sớm hoặc không đủ công hiển thị đỏ. Xác nhận hoặc huỷ công cho từng ca."
        actions={<MonthNav month={month} max={currentMonth()} onChange={(m) => { setPage(1); setMonth(m) }} />}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={(v) => { setTab(v as StatusTab); setPage(1) }} className="max-w-full min-w-0">
          <TabsList className={cn('h-9 max-w-full justify-start overflow-x-auto', NO_SCROLLBAR)}>
            <TabsTrigger value="all" className="gap-1.5 text-xs">
              Tất cả
              <CountBadge count={counts.all} />
            </TabsTrigger>
            <TabsTrigger value="flagged" className="gap-1.5 text-xs">
              Cần xác nhận
              <CountBadge count={counts.flagged} warn={counts.flagged > 0} />
            </TabsTrigger>
            <TabsTrigger value="reviewed" className="gap-1.5 text-xs">
              Đã xử lý
              <CountBadge count={counts.reviewed} />
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative min-w-0 sm:w-56">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            placeholder="Tìm tên nhân sự…"
            className="h-9 pl-8 text-base sm:pointer-fine:text-xs"
          />
        </div>
      </div>

      {query.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border p-8 text-center text-sm">
          <CircleAlert className="size-5 text-destructive" />
          <p>{getApiErrorMessage(query.error)}</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>Thử lại</Button>
        </div>
      ) : !filtered.length ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          <Radio className="size-5" />
          {rows.length === 0
            ? 'Chưa có dữ liệu chấm công Livestream trong tháng này.'
            : 'Không có dữ liệu phù hợp bộ lọc.'}
        </div>
      ) : (
        <>
          <div className="space-y-5">
            {dates.map((date) => (
              <section key={date}>
                <div className="mb-2 flex items-center gap-2">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs font-medium text-muted-foreground">{formatDate(date)}</span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {byDate.get(date)!.map((row) => (
                    <LiveCard key={row.attendanceId} row={row} review={review} />
                  ))}
                </div>
              </section>
            ))}
          </div>

          {pageCount > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Trang {safePage}/{pageCount} · {filtered.length} dòng · {allDates.length} ngày
              </span>
              <PaginationBar page={safePage} pageCount={pageCount} onChange={setPage} />
            </div>
          )}
        </>
      )}
    </PageContainer>
  )
}

function CountBadge({ count, warn }: { count: number; warn?: boolean }) {
  return (
    <span className={cn(
      'rounded-full px-1.5 text-[11px] leading-4 font-medium tabular-nums',
      warn ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400' : 'bg-muted-foreground/10 text-muted-foreground',
    )}>
      {count}
    </span>
  )
}

function LiveCard({ row, review }: { row: LiveMonitorRow; review: ReturnType<typeof useLiveReview> }) {
  const isFlagged = row.flagged && !row.review
  const isCancelled = row.review?.status === 'cancelled'
  const isConfirmed = row.review?.status === 'confirmed'

  return (
    <Card
      className={cn(
        'relative transition-shadow',
        isFlagged && 'ring-2 ring-red-400/50 dark:ring-red-500/40',
        isCancelled && 'opacity-60',
        isConfirmed && 'ring-2 ring-green-400/40 dark:ring-green-500/30',
      )}
    >
      <CardContent className="space-y-3 px-4 py-3">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className={cn('truncate font-medium', isCancelled && 'line-through')}>
              {row.fullName ?? '(chưa có tên)'}
            </p>
          </div>
          <StatusBadge row={row} />
        </div>

        {/* Shifts */}
        <div className="space-y-1.5">
          {row.shifts.length > 0 ? (
            row.shifts.map((shift) => (
              <div key={shift.shift} className="flex items-center gap-2 text-sm">
                <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-medium', SHIFT_COLOR[shift.shift])}>
                  {SHIFT_LABEL[shift.shift]}
                </span>
                <span className={cn('tabular-nums', !shift.inAt && 'text-destructive')}>
                  {formatTime(shift.inAt)}
                </span>
                <span className="text-muted-foreground">→</span>
                <span className={cn('tabular-nums', !shift.outAt && 'text-destructive')}>
                  {formatTime(shift.outAt)}
                </span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {shift.workedMinutes != null ? formatDuration(shift.workedMinutes) : '—'}
                </span>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">Không có giờ chấm</p>
          )}
        </div>

        {/* Summary + Actions */}
        <div className="flex items-center justify-between border-t pt-2.5">
          <div className="flex items-center gap-3 text-sm">
            <span className="flex items-center gap-1 text-muted-foreground">
              <Clock className="size-3.5" />
              <span className="font-medium text-foreground">{formatDuration(row.totalMinutes)}</span>
            </span>
            <span className="flex items-center gap-1 text-muted-foreground">
              <UserCheck className="size-3.5" />
              <span className={cn(
                'font-semibold tabular-nums',
                row.workdays >= 1 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400',
              )}>
                {row.workdays} công
              </span>
            </span>
          </div>

          {(row.flagged || row.review) && (
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant={isConfirmed ? 'default' : 'outline'}
                className={cn('h-7 gap-1 px-2 text-xs', isConfirmed && 'bg-green-600 hover:bg-green-700 dark:bg-green-700')}
                disabled={review.isPending}
                onClick={() => review.mutate({ attendanceId: row.attendanceId, status: 'confirmed' })}
              >
                <Check className="size-3.5" /> Xác nhận
              </Button>
              <Button
                size="sm"
                variant={isCancelled ? 'destructive' : 'outline'}
                className="h-7 gap-1 px-2 text-xs"
                disabled={review.isPending}
                onClick={() => review.mutate({ attendanceId: row.attendanceId, status: 'cancelled' })}
              >
                <X className="size-3.5" /> Huỷ công
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function StatusBadge({ row }: { row: LiveMonitorRow }) {
  if (row.review?.status === 'confirmed') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-700 dark:bg-green-900/40 dark:text-green-400">
        <Check className="size-3" /> Đã xác nhận
      </span>
    )
  }
  if (row.review?.status === 'cancelled') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-900/40 dark:text-red-400">
        <X className="size-3" /> Đã huỷ
      </span>
    )
  }
  if (row.flagged) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-900/40 dark:text-red-400">
        <CircleAlert className="size-3" /> Cần xác nhận
      </span>
    )
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-green-100/60 px-2 py-0.5 text-[11px] font-medium text-green-700/80 dark:bg-green-900/20 dark:text-green-400/70">
      <Check className="size-3" /> Đủ công
    </span>
  )
}
