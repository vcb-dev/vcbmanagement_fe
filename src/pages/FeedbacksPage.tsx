import { useState, useEffect, useRef, useMemo } from 'react'
import { Plus, Search } from 'lucide-react'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { PaginationBar } from '@/components/pagination-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMe } from '@/features/auth/use-auth'
import { FeedbackDetailPanel } from '@/features/feedbacks/FeedbackDetailPanel'
import { FeedbackFormDialog } from '@/features/feedbacks/FeedbackFormDialog'
import { FeedbackListPanel } from '@/features/feedbacks/FeedbackListPanel'
import type {
  FeedbackDetail,
  FeedbackStatus,
  SheetType,
} from '@/features/feedbacks/feedbacks.types'
import {
  useFeedbackCounts,
  useFeedbacks,
} from '@/features/feedbacks/use-feedbacks'
import { useMediaQuery } from '@/hooks/use-media-query'
import { keepKeyboardClosedOnTouch } from '@/lib/touch'
import { isManagerRole } from '@/lib/user-display'
import { cn } from '@/lib/utils'

/** Số feedback trên tab (như màn Duyệt đơn xin phép): còn feedback mới thì tô cam, các tab khác chữ nhạt. */
const COUNT = 'rounded-full px-1.5 text-[11px] leading-4 font-medium tabular-nums'
const COUNT_TONE = 'bg-muted-foreground/10 text-muted-foreground'
const OPEN_TONE = 'bg-amber-500/15 text-amber-700 dark:text-amber-400'

/**
 * Màn rộng: hai cột cao bằng vùng nhìn như màn Duyệt đơn xin phép, chỉ danh sách cuộn, chi tiết đứng yên bên phải
 * (dài hơn màn hình thì cuộn riêng). Màn hẹp: chỉ có danh sách, bấm một feedback thì chi tiết mở trong sheet.
 */
export function FeedbacksPage() {
  const { data: me } = useMe()
  const isStaff = !!me && !isManagerRole(me.role)

  // Filters state
  const [statusTab, setStatusTab] = useState<'all' | FeedbackStatus>('all')
  const [sheetType, setSheetType] = useState<'all' | SheetType>('all')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const wide = useMediaQuery('(min-width: 1024px)')
  const detailRef = useRef<HTMLDivElement | null>(null)
  // Giữ feedback vừa xem trong sheet lúc sheet đang trượt ra, để nội dung không biến mất giữa chừng.
  const [sheetId, setSheetId] = useState(selectedId)
  if (selectedId !== null && selectedId !== sheetId) setSheetId(selectedId)

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const handleStatusChange = (val: string) => {
    setStatusTab(val as 'all' | FeedbackStatus)
    setPage(1)
  }

  const handleSheetTypeChange = (val: string) => {
    setSheetType(val as 'all' | SheetType)
    setPage(1)
  }

  // Data fetching
  const { data: counts } = useFeedbackCounts()
  const { data, isLoading } = useFeedbacks({
    status: statusTab === 'all' ? undefined : statusTab,
    sheetType: sheetType === 'all' ? undefined : sheetType,
    q: debouncedSearch || undefined,
    page,
  })

  const items = useMemo(() => data?.items ?? [], [data?.items])
  const total = data?.total ?? 0
  const pageSize = data?.pageSize ?? 30
  const pageCount = Math.ceil(total / pageSize)

  const activeSelectedId =
    selectedId && items.some((i) => i.id === selectedId)
      ? selectedId
      : (items[0]?.id ?? null)

  // Đổi feedback thì cột chi tiết (cuộn riêng khi dài hơn màn hình) về đầu, để thấy người gửi và nội dung mới.
  useEffect(() => {
    if (detailRef.current) detailRef.current.scrollTop = 0
  }, [activeSelectedId])

  const handleDeleted = () => {
    setSelectedId(null)
  }

  const handleCreated = (detail: FeedbackDetail) => {
    setStatusTab('all')
    setSheetType('all')
    setSearch('')
    setDebouncedSearch('')
    setPage(1)
    setSelectedId(detail.id)
  }

  return (
    <PageContainer>
      <PageHeader
        title="Feedback"
        description="Mỗi feedback gắn với một bản chốt công tháng (full-time hoặc part-time). Quản lý trả lời là feedback được đánh dấu đã xử lý; nhân viên trả lời lại thì feedback mở lại."
        actions={
          <Button onClick={() => setFormOpen(true)} className="gap-1.5 shadow-xs">
            <Plus className="size-4" />
            {isStaff ? 'Gửi feedback' : 'Ghi nhận feedback'}
          </Button>
        }
      />

      {/* Không có thẻ số riêng: số feedback từng trạng thái nằm ngay trên tab, để hai cột bên dưới vừa một màn hình. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={statusTab} onValueChange={handleStatusChange} className="w-auto">
          <TabsList className="h-9">
            {(
              [
                ['all', 'Tất cả'],
                ['open', 'Mới'],
                ['resolved', 'Đã xử lý'],
              ] as const
            ).map(([value, label]) => (
              <TabsTrigger key={value} value={value} className="gap-1.5 text-xs">
                {label}
                {counts && (
                  <span className={cn(COUNT, value === 'open' && counts.open > 0 ? OPEN_TONE : COUNT_TONE)}>
                    {counts[value].toLocaleString('vi-VN')}
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search box */}
          <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-initial">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo người gửi hoặc nội dung…"
              className="h-9 pl-8 text-base pointer-fine:text-xs"
            />
          </div>

          {/* Sheet type select */}
          <Select value={sheetType} onValueChange={handleSheetTypeChange}>
            <SelectTrigger className="h-9 w-48 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả bản chốt công</SelectItem>
              <SelectItem value="full_time">Chốt công full-time</SelectItem>
              <SelectItem value="part_time">Chốt công part-time</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Màn rộng: cao bằng vùng nhìn, danh sách và chi tiết cuộn riêng (cùng khung với màn Duyệt đơn xin phép). */}
      <div className="grid grid-cols-1 gap-6 lg:h-[calc(100dvh-13rem)] lg:min-h-96 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          <div className="min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
            <FeedbackListPanel
              items={items}
              selectedId={wide ? activeSelectedId : selectedId}
              onSelect={setSelectedId}
              isLoading={isLoading}
            />
          </div>
          {pageCount > 1 && (
            <div className="flex shrink-0 justify-center">
              <PaginationBar page={page} pageCount={pageCount} onChange={setPage} />
            </div>
          )}
        </div>

        {wide ? (
          <div ref={detailRef} className="min-h-0 min-w-0 overflow-y-auto overscroll-contain rounded-xl">
            <FeedbackDetailPanel id={activeSelectedId} onDeleted={handleDeleted} />
          </div>
        ) : (
          <Sheet open={selectedId !== null} onOpenChange={(open) => !open && setSelectedId(null)}>
            <SheetContent
              className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
              onOpenAutoFocus={keepKeyboardClosedOnTouch}
            >
              <SheetTitle className="sr-only">Chi tiết feedback</SheetTitle>
              <SheetDescription className="sr-only">Nội dung feedback, bản chốt công liên quan và các trả lời.</SheetDescription>
              <div className="flex flex-1 flex-col overflow-y-auto overscroll-contain p-3 pt-12">
                {sheetId && <FeedbackDetailPanel id={sheetId} onDeleted={handleDeleted} />}
              </div>
            </SheetContent>
          </Sheet>
        )}
      </div>

      <FeedbackFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        onCreated={handleCreated}
      />
    </PageContainer>
  )
}
