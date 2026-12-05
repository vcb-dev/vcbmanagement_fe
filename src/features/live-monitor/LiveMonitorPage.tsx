import { Check, CircleAlert, Clock, Pencil, Radio, Save, Search, UserCheck, Users, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { MonthNav } from '@/components/month-nav'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { PaginationBar } from '@/components/pagination-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatDate, formatDuration, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { getApiErrorMessage } from '@/lib/api-client'
import { NO_SCROLLBAR } from '@/lib/scroll'
import type { LiveMonitorRow } from './live-monitor.types'
import { useLiveEdit, useLiveMonitor, useLiveReview } from './use-live-monitor'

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
  const edit = useLiveEdit()

  const rows = query.data?.rows ?? []

  const stats = useMemo(() => {
    const flagged = rows.filter((r) => r.flagged && !r.review).length
    const reviewed = rows.filter((r) => !!r.review).length
    const totalWorkdays = rows.reduce((s, r) => s + r.workdays, 0)
    const uniqueUsers = new Set(rows.map((r) => r.userId)).size
    return { all: rows.length, flagged, reviewed, totalWorkdays, uniqueUsers }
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
        description="Quản lý chấm công đội Livestream. Sửa giờ hoặc từ chối cho từng ca."
        actions={<MonthNav month={month} max={currentMonth()} onChange={(m) => { setPage(1); setMonth(m) }} />}
      />

      {/* Stats bar */}
      {!query.isPending && rows.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatCard icon={Users} label="Nhân sự" value={stats.uniqueUsers} />
          <StatCard icon={Clock} label="Tổng ca" value={stats.all} />
          <StatCard icon={CircleAlert} label="Cần xử lý" value={stats.flagged} variant={stats.flagged > 0 ? 'warn' : undefined} />
          <StatCard icon={Check} label="Đã xử lý" value={stats.reviewed} variant={stats.reviewed > 0 ? 'success' : undefined} />
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={(v) => { setTab(v as StatusTab); setPage(1) }} className="max-w-full min-w-0">
          <TabsList className={cn('h-9 max-w-full justify-start overflow-x-auto', NO_SCROLLBAR)}>
            <TabsTrigger value="all" className="gap-1.5 text-xs">
              Tất cả
              <CountBadge count={stats.all} />
            </TabsTrigger>
            <TabsTrigger value="flagged" className="gap-1.5 text-xs">
              Cần xử lý
              <CountBadge count={stats.flagged} warn={stats.flagged > 0} />
            </TabsTrigger>
            <TabsTrigger value="reviewed" className="gap-1.5 text-xs">
              Đã xử lý
              <CountBadge count={stats.reviewed} />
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
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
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
          <div className="space-y-4">
            {dates.map((date) => {
              const dateRows = byDate.get(date)!
              return (
                <section key={date} className="overflow-hidden rounded-xl border bg-muted/30">
                  <div className="flex items-center justify-between border-b bg-muted/50 px-4 py-2">
                    <span className="text-sm font-semibold">{formatDate(date)}</span>
                    <span className="text-xs text-muted-foreground">{dateRows.length} ca</span>
                  </div>
                  <div className="divide-y">
                    {dateRows.map((row) => (
                      <LiveRow key={row.attendanceId} row={row} review={review} edit={edit} />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>

          {pageCount > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Trang {safePage}/{pageCount} · {filtered.length} ca · {allDates.length} ngày
              </span>
              <PaginationBar page={safePage} pageCount={pageCount} onChange={setPage} />
            </div>
          )}
        </>
      )}
    </PageContainer>
  )
}

function StatCard({ icon: Icon, label, value, variant }: {
  icon: typeof Users
  label: string
  value: number
  variant?: 'warn' | 'success'
}) {
  return (
    <div className={cn(
      'flex items-center gap-3 rounded-xl border px-4 py-3',
      variant === 'warn' && 'border-red-200 bg-red-50/50 dark:border-red-900/50 dark:bg-red-950/20',
      variant === 'success' && 'border-green-200 bg-green-50/50 dark:border-green-900/50 dark:bg-green-950/20',
      !variant && 'bg-card',
    )}>
      <div className={cn(
        'flex size-9 items-center justify-center rounded-lg',
        variant === 'warn' ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400'
          : variant === 'success' ? 'bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-400'
          : 'bg-muted text-muted-foreground',
      )}>
        <Icon className="size-4" />
      </div>
      <div>
        <p className="text-xl font-bold tabular-nums leading-tight">{value}</p>
        <p className="text-[11px] text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}

function CountBadge({ count, warn }: { count: number; warn?: boolean }) {
  return (
    <span className={cn(
      'rounded-full px-1.5 text-[11px] leading-4 font-medium tabular-nums',
      warn ? 'bg-red-500/15 text-red-700 dark:text-red-400' : 'bg-muted-foreground/10 text-muted-foreground',
    )}>
      {count}
    </span>
  )
}

function isoToHhmm(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false }).slice(0, 5)
}

function LiveRow({ row, review, edit }: { row: LiveMonitorRow; review: ReturnType<typeof useLiveReview>; edit: ReturnType<typeof useLiveEdit> }) {
  const [editing, setEditing] = useState(false)
  const [times, setTimes] = useState<Record<string, { inAt: string; outAt: string }>>({})

  const isFlagged = row.flagged && !row.review
  const isConfirmed = row.review?.status === 'confirmed'
  const isEdited = row.review?.status === 'edited'

  const startEdit = () => {
    const t: Record<string, { inAt: string; outAt: string }> = {}
    for (const s of row.shifts) {
      t[s.shift] = { inAt: isoToHhmm(s.inAt), outAt: isoToHhmm(s.outAt) }
    }
    setTimes(t)
    setEditing(true)
  }

  const saveEdit = async () => {
    const payload: Record<string, string | null> = {}
    for (const s of row.shifts) {
      const t = times[s.shift]
      if (t) {
        payload[`${s.shift}InAt`] = t.inAt || null
        payload[`${s.shift}OutAt`] = t.outAt || null
      }
    }
    await edit.mutateAsync({ attendanceId: row.attendanceId, ...payload })
    setEditing(false)
  }

  const updateTime = (shift: string, field: 'inAt' | 'outAt', value: string) => {
    setTimes((prev) => ({ ...prev, [shift]: { ...prev[shift], [field]: value } }))
  }

  return (
    <div className={cn(
      'flex flex-col gap-2 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:gap-4',
      isFlagged && 'bg-red-50/60 dark:bg-red-950/10',
      isConfirmed && 'bg-amber-50/40 dark:bg-amber-950/10',
      isEdited && 'bg-blue-50/40 dark:bg-blue-950/10',
      !isFlagged && !isConfirmed && !isEdited && !row.flagged && 'bg-card',
    )}>
      {/* Name + Status */}
      <div className="flex min-w-0 items-center gap-2 sm:w-44 sm:shrink-0">
        <div className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold',
          isFlagged ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'
            : isEdited ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400'
            : isConfirmed ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400'
            : 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
        )}>
          {(row.fullName ?? '?')[0]}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{row.fullName ?? '(chưa có tên)'}</p>
          <StatusBadge row={row} />
        </div>
      </div>

      {/* Shifts */}
      <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1">
        {row.shifts.map((shift) => (
          <div key={shift.shift} className="flex items-center gap-1.5 text-sm">
            <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-medium', SHIFT_COLOR[shift.shift])}>
              {SHIFT_LABEL[shift.shift]}
            </span>
            {editing ? (
              <>
                <input
                  type="time"
                  value={times[shift.shift]?.inAt ?? ''}
                  onChange={(e) => updateTime(shift.shift, 'inAt', e.target.value)}
                  className="h-6 w-20 rounded border bg-background px-1 text-xs tabular-nums"
                />
                <span className="text-muted-foreground">→</span>
                <input
                  type="time"
                  value={times[shift.shift]?.outAt ?? ''}
                  onChange={(e) => updateTime(shift.shift, 'outAt', e.target.value)}
                  className="h-6 w-20 rounded border bg-background px-1 text-xs tabular-nums"
                />
              </>
            ) : (
              <>
                <span className={cn('tabular-nums text-xs', !shift.inAt && 'text-destructive')}>
                  {formatTime(shift.inAt)}
                </span>
                <span className="text-xs text-muted-foreground">→</span>
                <span className={cn('tabular-nums text-xs', !shift.outAt && 'text-destructive')}>
                  {formatTime(shift.outAt)}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  ({shift.workedMinutes != null ? formatDuration(shift.workedMinutes) : '—'})
                </span>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Summary */}
      <div className="flex items-center gap-3 text-sm sm:w-28 sm:shrink-0 sm:justify-end">
        <span className="flex items-center gap-1 text-muted-foreground">
          <Clock className="size-3" />
          <span className="text-xs font-medium text-foreground">{formatDuration(row.totalMinutes)}</span>
        </span>
        <span className={cn(
          'text-xs font-bold tabular-nums',
          row.workdays >= 1 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400',
        )}>
          {row.workdays} công
        </span>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 sm:w-36 sm:shrink-0 sm:justify-end">
        {editing ? (
          <>
            <Button
              size="sm"
              variant="default"
              className="h-7 gap-1 px-2.5 text-xs"
              disabled={edit.isPending}
              onClick={() => void saveEdit()}
            >
              <Save className="size-3" /> Lưu
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 gap-1 px-2 text-xs"
              disabled={edit.isPending}
              onClick={() => setEditing(false)}
            >
              Huỷ
            </Button>
          </>
        ) : (row.flagged || row.review) ? (
          <>
            <Button
              size="sm"
              variant={isEdited ? 'default' : 'outline'}
              className={cn('h-7 gap-1 px-2.5 text-xs', isEdited && 'bg-blue-600 hover:bg-blue-700 dark:bg-blue-700')}
              disabled={review.isPending || edit.isPending}
              onClick={startEdit}
            >
              <Pencil className="size-3" /> Sửa
            </Button>
            <Button
              size="sm"
              variant={isConfirmed ? 'default' : 'outline'}
              className={cn('h-7 gap-1 px-2.5 text-xs', isConfirmed && 'bg-amber-600 hover:bg-amber-700 dark:bg-amber-700')}
              disabled={review.isPending || edit.isPending}
              onClick={() => review.mutate({ attendanceId: row.attendanceId, status: 'confirmed' })}
            >
              <X className="size-3" /> Từ chối
            </Button>
          </>
        ) : null}
      </div>
    </div>
  )
}

function StatusBadge({ row }: { row: LiveMonitorRow }) {
  if (row.review?.status === 'edited') {
    return (
      <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">Đã sửa</span>
    )
  }
  if (row.review?.status === 'confirmed') {
    return (
      <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">Đã từ chối</span>
    )
  }
  if (row.review?.status === 'cancelled') {
    return (
      <span className="text-[11px] font-medium text-red-600 dark:text-red-400">Đã huỷ</span>
    )
  }
  if (row.flagged) {
    return (
      <span className="text-[11px] font-medium text-red-600 dark:text-red-400">Cần xử lý</span>
    )
  }
  return (
    <span className="text-[11px] font-medium text-green-600 dark:text-green-400">Đủ công</span>
  )
}
