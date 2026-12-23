import { CheckCheck, CircleAlert, ClockPlus, Loader2, Search } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { PaginationFooter } from '@/components/pagination-footer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMe } from '@/features/auth/use-auth'
import { OvertimeApprovalCard, STATUS_LABEL } from '@/features/overtime-approvals/OvertimeApprovalCard'
import type { OvertimeApprovalStatus } from '@/features/overtime-approvals/overtime-approvals.types'
import { useApproveAllOvertime, useOvertimeApprovals } from '@/features/overtime-approvals/use-overtime-approvals'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { getApiErrorMessage } from '@/lib/api-client'
import { NO_SCROLLBAR } from '@/lib/scroll'
import { isManagerRole } from '@/lib/user-display'
import { cn } from '@/lib/utils'

type StatusTab = 'all' | OvertimeApprovalStatus
const TABS: StatusTab[] = ['pending', 'approved', 'rejected', 'all']
const COUNT = 'rounded-full px-1.5 text-[11px] leading-4 font-medium tabular-nums'
const COUNT_TONE = 'bg-muted-foreground/10 text-muted-foreground'
const PENDING_TONE = 'bg-amber-500/15 text-amber-700 dark:text-amber-400'

const oneOf = <T extends string>(value: string | null, options: readonly T[]): T | undefined => options.find((o) => o === value)

/**
 * Duyệt tăng ca cho trưởng nhóm, quản lý, HR, admin. Nhân sự check-out tăng ca (đã cam kết giờ chính xác) thì tăng ca gửi
 * người quản lý trên VCB (như đơn xin phép), không có thì gửi chung Quản lý / HR. Chỉ khi được duyệt giờ tăng ca mới được
 * tính vào màn Tăng ca / Chốt công tháng. Trang khác mở sẵn bộ lọc qua URL (chỉ đọc lúc mở): `?status=&q=&id=`.
 */
export function OvertimeApprovalsPage() {
  // Bộ lọc trên URL chỉ đọc lúc mở: mở một dòng khác từ chuông thông báo khi đang ở trang này thì dựng lại trang.
  const { search } = useLocation()
  return <OvertimeApprovalsView key={search} />
}

function OvertimeApprovalsView() {
  const [params] = useSearchParams()
  const { data: me } = useMe()
  const showMineFilter = isManagerRole(me?.role)
  const [status, setStatus] = useState<StatusTab>(() => oneOf(params.get('status'), TABS) ?? 'pending')
  const [mineOnly, setMineOnly] = useState(false)
  const [search, setSearch] = useState(() => params.get('q') ?? '')
  const q = useDebouncedValue(search.trim())
  const [page, setPage] = useState(1)
  const selectedId = params.get('id')

  const query = useOvertimeApprovals({
    status: status === 'all' ? undefined : status,
    q: q || undefined,
    approver: mineOnly ? 'me' : undefined,
    page,
  })
  const data = query.data
  const counts = data?.counts
  const approveAll = useApproveAllOvertime()
  const [confirmAll, setConfirmAll] = useState(false)
  /** Số dòng chờ duyệt mình duyệt được theo bộ lọc (tìm kiếm, "Gửi tôi duyệt"), không phụ thuộc tab đang xem. */
  const reviewable = data?.reviewablePending ?? 0
  const filter = { q: q || undefined, approver: mineOnly ? ('me' as const) : undefined }

  return (
    <PageContainer>
      <PageHeader
        title="Duyệt tăng ca"
        description={
          <>
            Xem ảnh check-in / check-out tăng ca của nhân sự rồi duyệt.
            <span className="hidden sm:inline"> Chỉ khi được duyệt, giờ tăng ca (×1,25) mới được tính vào màn Tăng ca và Chốt công tháng.</span>
          </>
        }
      />

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <Tabs
          value={status}
          onValueChange={(v) => {
            setStatus(v as StatusTab)
            setPage(1)
          }}
          className="max-w-full min-w-0"
        >
          <TabsList className={cn('h-9 max-w-full justify-start overflow-x-auto', NO_SCROLLBAR)}>
            {TABS.map((t) => (
              <TabsTrigger key={t} value={t} className="gap-1.5 text-xs">
                {t === 'all' ? 'Tất cả' : STATUS_LABEL[t]}
                {counts && (
                  <span className={cn(COUNT, t === 'pending' && counts.pending > 0 ? PENDING_TONE : COUNT_TONE)}>
                    {counts[t].toLocaleString('vi-VN')}
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:w-60 sm:min-w-[200px] sm:flex-initial">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm tên hoặc email…"
              aria-label="Tìm nhân sự"
              className="h-9 pl-8 text-base sm:pointer-fine:text-xs"
            />
          </div>
          {showMineFilter && (
            <button
              type="button"
              aria-pressed={mineOnly}
              title="Tăng ca gửi đích danh bạn và gửi chung Quản lý / HR"
              onClick={() => {
                setMineOnly(!mineOnly)
                setPage(1)
              }}
              className={cn(
                'h-9 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                mineOnly ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted/60',
              )}
            >
              Gửi tôi duyệt
            </button>
          )}
          {reviewable > 0 && (
            <Button size="sm" className="h-9" disabled={approveAll.isPending} onClick={() => setConfirmAll(true)}>
              {approveAll.isPending ? <Loader2 className="animate-spin" /> : <CheckCheck />}
              Duyệt tất cả ({reviewable.toLocaleString('vi-VN')})
            </Button>
          )}
        </div>
      </div>

      {query.isPending ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-80 w-full rounded-xl" />
          ))}
        </div>
      ) : query.isError && !data ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border p-8 text-center text-sm">
          <CircleAlert className="size-5 text-destructive" />
          <p>{getApiErrorMessage(query.error)}</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      ) : !data?.items.length ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          <ClockPlus className="size-5" />
          {status === 'pending' ? 'Không có tăng ca nào đang chờ duyệt.' : 'Không có tăng ca phù hợp. Thử đổi bộ lọc hoặc từ khoá.'}
        </div>
      ) : (
        <div className={cn('grid items-start gap-3 lg:grid-cols-2', query.isFetching && 'opacity-70')}>
          {data.items.map((item) => (
            <OvertimeApprovalCard key={item.id} item={item} selected={item.id === selectedId} />
          ))}
        </div>
      )}

      <PaginationFooter data={data} unit="ngày tăng ca" onPageChange={setPage} />

      <ConfirmDialog
        open={confirmAll}
        title={`Duyệt tất cả ${reviewable.toLocaleString('vi-VN')} tăng ca?`}
        description={`Duyệt mọi tăng ca đang chờ bạn duyệt${q ? ` khớp “${q}”` : ''}${mineOnly ? ', chỉ dòng gửi bạn' : ''}, kể cả dòng ở trang khác. Giờ tăng ca (×1,25) được tính ngay vào màn Tăng ca và Chốt công tháng. Vẫn đổi lại được từng dòng sau đó.`}
        confirmLabel="Duyệt tất cả"
        variant="default"
        pending={approveAll.isPending}
        onCancel={() => setConfirmAll(false)}
        onConfirm={() => approveAll.mutate(filter, { onSettled: () => setConfirmAll(false) })}
      />
    </PageContainer>
  )
}
