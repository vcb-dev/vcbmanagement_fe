import { useState } from 'react'
import { MonthNav } from '@/components/month-nav'
import { PaginationFooter } from '@/components/pagination-footer'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiErrorMessage } from '@/lib/api-client'
import { todayYmd } from '@/lib/format'
import { PartTimeSheetTable } from './PartTimeSheetTable'
import { PartTimeUserSheet } from './PartTimeUserSheet'
import { usePartTimeSheets } from './use-part-time-admin'

export function PartTimeClosingTab({
  month,
  onMonthChange,
}: {
  month: string
  onMonthChange: (m: string) => void
}) {
  const currentMonth = todayYmd().slice(0, 7)
  // Đổi tháng thì về trang 1: trang gắn với tháng, khác tháng là bỏ.
  const [paging, setPaging] = useState({ month, page: 1 })
  const page = paging.month === month ? paging.page : 1
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)

  const { data, isPending, isError, error, refetch } = usePartTimeSheets(month, page)
  const rows = data?.items ?? []

  const selectedRow = rows.find((r) => r.user.id === selectedUserId) ?? null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          {month < currentMonth
            ? 'Số liệu tự cập nhật theo chấm công. Tháng đã kết thúc, nhân viên tự xác nhận ở Công của tôi.'
            : 'Số liệu tự cập nhật theo chấm công. Hết tháng nhân viên tự xác nhận ở Công của tôi.'}
        </div>
        <MonthNav month={month} max={currentMonth} onChange={onMonthChange} />
      </div>

      {isError ? (
        <p className="py-8 text-center text-sm text-destructive">
          {getApiErrorMessage(error)}{' '}
          <button type="button" className="underline" onClick={() => void refetch()}>
            Thử lại
          </button>
        </p>
      ) : isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : (
        <div className="space-y-3">
          <PartTimeSheetTable rows={rows} onSelect={setSelectedUserId} />
          <PaginationFooter
            data={data}
            unit="nhân sự"
            onPageChange={(p) => setPaging({ month, page: p })}
          />
        </div>
      )}

      <PartTimeUserSheet
        row={selectedRow}
        month={month}
        onClose={() => setSelectedUserId(null)}
      />
    </div>
  )
}
