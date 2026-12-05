import { Check, CircleAlert, Radio, X } from 'lucide-react'
import { useState } from 'react'
import { MonthNav } from '@/components/month-nav'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatDate, formatDuration, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { getApiErrorMessage } from '@/lib/api-client'
import type { LiveMonitorRow } from './live-monitor.types'
import { useLiveMonitor, useLiveReview } from './use-live-monitor'

const SHIFT_LABEL: Record<string, string> = { morning: 'Sáng', afternoon: 'Chiều', evening: 'Tối' }

const currentMonth = () => new Date().toISOString().slice(0, 7)

export function LiveMonitorPage() {
  const [month, setMonth] = useState(currentMonth)
  const query = useLiveMonitor(month)
  const review = useLiveReview()

  const rows = query.data?.rows ?? []
  const byDate = new Map<string, LiveMonitorRow[]>()
  for (const r of rows) {
    const list = byDate.get(r.workDate) ?? []
    list.push(r)
    byDate.set(r.workDate, list)
  }
  const dates = [...byDate.keys()].sort().reverse()

  return (
    <PageContainer>
      <PageHeader
        title="Theo dõi Livestream"
        description="Ca về sớm hoặc không đủ công hiển thị đỏ. Xác nhận hoặc huỷ công cho từng ca."
        actions={<MonthNav month={month} max={currentMonth()} onChange={setMonth} />}
      />

      {query.isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border p-8 text-center text-sm">
          <CircleAlert className="size-5 text-destructive" />
          <p>{getApiErrorMessage(query.error)}</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      ) : !rows.length ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          <Radio className="size-5" />
          Chưa có dữ liệu chấm công Livestream trong tháng này.
        </div>
      ) : (
        <div className="space-y-6">
          {dates.map((date) => (
            <div key={date} className="rounded-xl border">
              <div className="border-b bg-muted/40 px-4 py-2.5 text-sm font-medium">{formatDate(date)}</div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[140px]">Nhân sự</TableHead>
                      <TableHead>Ca</TableHead>
                      <TableHead>Vào</TableHead>
                      <TableHead>Ra</TableHead>
                      <TableHead>Số giờ ca</TableHead>
                      <TableHead>Tổng giờ</TableHead>
                      <TableHead>Công</TableHead>
                      <TableHead className="min-w-[100px]">Trạng thái</TableHead>
                      <TableHead className="min-w-[180px]">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {byDate.get(date)!.map((row) => {
                      const isFlagged = row.flagged && !row.review
                      const isCancelled = row.review?.status === 'cancelled'
                      const isConfirmed = row.review?.status === 'confirmed'

                      return row.shifts.length > 0 ? (
                        row.shifts.map((shift, i) => (
                          <TableRow
                            key={`${row.attendanceId}-${shift.shift}`}
                            className={cn(
                              isFlagged && 'bg-red-50 dark:bg-red-950/30',
                              isCancelled && 'bg-red-50/50 dark:bg-red-950/20 line-through opacity-60',
                              isConfirmed && 'bg-green-50/50 dark:bg-green-950/20',
                            )}
                          >
                            {i === 0 && (
                              <TableCell rowSpan={row.shifts.length} className="align-top font-medium">
                                {row.fullName ?? '(chưa có tên)'}
                              </TableCell>
                            )}
                            <TableCell>{SHIFT_LABEL[shift.shift] ?? shift.shift}</TableCell>
                            <TableCell className={cn(!shift.inAt && 'text-destructive')}>
                              {formatTime(shift.inAt)}
                            </TableCell>
                            <TableCell className={cn(!shift.outAt && 'text-destructive')}>
                              {formatTime(shift.outAt)}
                            </TableCell>
                            <TableCell>{shift.workedMinutes != null ? formatDuration(shift.workedMinutes) : '—'}</TableCell>
                            {i === 0 && (
                              <>
                                <TableCell rowSpan={row.shifts.length} className="align-top font-medium">
                                  {formatDuration(row.totalMinutes)}
                                </TableCell>
                                <TableCell rowSpan={row.shifts.length} className="align-top font-medium">
                                  {row.workdays}
                                </TableCell>
                                <TableCell rowSpan={row.shifts.length} className="align-top">
                                  <ReviewBadge row={row} />
                                </TableCell>
                                <TableCell rowSpan={row.shifts.length} className="align-top">
                                  <ReviewActions row={row} review={review} />
                                </TableCell>
                              </>
                            )}
                          </TableRow>
                        ))
                      ) : (
                        <TableRow key={row.attendanceId}>
                          <TableCell className="font-medium">{row.fullName ?? '(chưa có tên)'}</TableCell>
                          <TableCell colSpan={4} className="text-muted-foreground">Không có giờ chấm</TableCell>
                          <TableCell>{formatDuration(row.totalMinutes)}</TableCell>
                          <TableCell>{row.workdays}</TableCell>
                          <TableCell><ReviewBadge row={row} /></TableCell>
                          <TableCell><ReviewActions row={row} review={review} /></TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  )
}

function ReviewBadge({ row }: { row: LiveMonitorRow }) {
  if (row.review?.status === 'confirmed') {
    return <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/40 dark:text-green-400">
      <Check className="size-3" /> Đã xác nhận
    </span>
  }
  if (row.review?.status === 'cancelled') {
    return <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-900/40 dark:text-red-400">
      <X className="size-3" /> Đã huỷ công
    </span>
  }
  if (row.flagged) {
    return <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
      <CircleAlert className="size-3" /> Cần xác nhận
    </span>
  }
  return <span className="text-xs text-muted-foreground">Đủ công</span>
}

function ReviewActions({ row, review }: { row: LiveMonitorRow; review: ReturnType<typeof useLiveReview> }) {
  if (!row.flagged && !row.review) return null

  return (
    <div className="flex items-center gap-1.5">
      <Button
        size="sm"
        variant={row.review?.status === 'confirmed' ? 'default' : 'outline'}
        className="h-7 gap-1 px-2 text-xs"
        disabled={review.isPending}
        onClick={() => review.mutate({ attendanceId: row.attendanceId, status: 'confirmed' })}
      >
        <Check className="size-3.5" /> Xác nhận
      </Button>
      <Button
        size="sm"
        variant={row.review?.status === 'cancelled' ? 'destructive' : 'outline'}
        className="h-7 gap-1 px-2 text-xs"
        disabled={review.isPending}
        onClick={() => review.mutate({ attendanceId: row.attendanceId, status: 'cancelled' })}
      >
        <X className="size-3.5" /> Huỷ công
      </Button>
    </div>
  )
}
