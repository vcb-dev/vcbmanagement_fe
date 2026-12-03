import { CalendarPlus, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { PaginationFooter } from '@/components/pagination-footer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type {
  AnnualLeaveRow,
  LeaveFilter,
  LeaveSort,
} from '@/features/annual-leaves/annual-leaves.types'
import { AddLeaveRowDialog } from '@/features/annual-leaves/AddLeaveRowDialog'
import { AnnualLeaveTable } from '@/features/annual-leaves/AnnualLeaveTable'
import { LeaveEditSheet } from '@/features/annual-leaves/LeaveEditSheet'
import { MissingLeavePanel } from '@/features/annual-leaves/MissingLeavePanel'
import { RecordLeaveDialog } from '@/features/annual-leaves/RecordLeaveDialog'
import {
  useAnnualLeaves,
  useDeleteLeaveRow,
  useRecordableLeaves,
} from '@/features/annual-leaves/use-annual-leaves'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { getApiErrorMessage } from '@/lib/api-client'
import { todayYmd } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Ô nhập và ô chọn: trên màn cảm ứng cao 40px cho dễ bấm. */
const TOUCH_FIELD = 'pointer-coarse:h-10'
const TOUCH_SELECT = 'pointer-coarse:data-[size=default]:h-10'

export function AnnualLeavesPage() {
  const currentYear = useMemo(() => Number(todayYmd().slice(0, 4)), [])
  const [year, setYear] = useState<number>(currentYear)
  const [filter, setFilter] = useState<LeaveFilter>('all')
  const [search, setSearch] = useState<string>('')
  const [sort, setSort] = useState<LeaveSort>('added')

  const [addDialogOpen, setAddDialogOpen] = useState(false)
  /** Người chọn sẵn khi mở "Thêm dòng phép" từ tab Chưa có phép. */
  const [addUserId, setAddUserId] = useState<string | null>(null)
  const [recordDialogOpen, setRecordDialogOpen] = useState(false)
  const [recordRowId, setRecordRowId] = useState<string | null>(null)
  const [editingRow, setEditingRow] = useState<AnnualLeaveRow | null>(null)
  const [deletingRow, setDeletingRow] = useState<AnnualLeaveRow | null>(null)

  // Lọc tab, tìm, sắp xếp và phân trang làm ở BE. Đổi năm hoặc bộ lọc thì về trang 1.
  const q = useDebouncedValue(search.trim())
  const filterKey = [year, filter, sort, q].join('|')
  const [paging, setPaging] = useState({ key: filterKey, page: 1 })
  const page = paging.key === filterKey ? paging.page : 1

  const { data, isLoading } = useAnnualLeaves({ year, page, filter, sort, q: q || undefined })
  const rows = data?.items ?? []
  const counts = data?.counts
  const deleteMutation = useDeleteLeaveRow()

  const recordable = useRecordableLeaves(year, recordDialogOpen)
  const recordableRows = recordable.data ?? []

  const yearOptions = useMemo(() => {
    const options: number[] = []
    for (let y = currentYear - 2; y <= currentYear + 1; y++) {
      options.push(y)
    }
    return options
  }, [currentYear])

  const handleOpenRecordTop = () => {
    if (!counts) return
    if (counts.all === 0) {
      toast('Chưa có dòng phép năm nào. Hãy thêm trước.')
      return
    }
    if (counts.recordable === 0) {
      toast(`Chưa có nhân sự nào có phép năm ${year}.`)
      return
    }
    setRecordRowId(null)
    setRecordDialogOpen(true)
  }

  const handleRecordRow = (row: AnnualLeaveRow) => {
    setRecordRowId(row.id)
    setRecordDialogOpen(true)
  }

  const handleEditRow = (row: AnnualLeaveRow) => {
    setEditingRow(row)
  }

  const handleDeleteRow = (row: AnnualLeaveRow) => {
    setDeletingRow(row)
  }

  const handleConfirmDelete = async () => {
    if (!deletingRow) return
    try {
      await deleteMutation.mutateAsync(deletingRow.id)
      setDeletingRow(null)
    } catch (err) {
      toast.error(getApiErrorMessage(err))
      setDeletingRow(null)
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title={`Phép năm ${year}`}
        hideTitleOnPhone
        description={
          <>
            {/* Điện thoại: chỉ giữ ý chính, đoạn giải thích đầy đủ hiện từ md trở lên. */}
            <span className="md:hidden">
              Từ tháng đóng BHXH, mỗi tháng mới bắt đầu được cộng 1 ngày phép. Chỉ áp dụng cho nhân sự full-time.
            </span>
            <span className="hidden md:inline">
              Mỗi người một dòng phép năm: phép cả năm và số ngày nghỉ từng tháng. Từ tháng đóng
              BHXH, mỗi tháng mới bắt đầu được cộng 1 ngày phép (không vượt phép cả năm); sang năm tính lại. Số còn lại hệ thống tự tính. Tháng
              trước ngày đóng BHXH hiện sọc chéo; chưa có ngày đóng BHXH thì chưa có phép. Chỉ áp dụng cho nhân sự
              full-time.
            </span>
          </>
        }
        actions={
          // Điện thoại: chọn năm rộng hết hàng, hai nút chia đôi hàng dưới.
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            <Select
              value={String(year)}
              onValueChange={(val) => setYear(Number(val))}
            >
              <SelectTrigger className={cn('col-span-2 w-full sm:w-28', TOUCH_SELECT)} aria-label="Chọn năm">
                <SelectValue placeholder="Chọn năm" />
              </SelectTrigger>
              <SelectContent>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    Năm {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              className="gap-1.5 pointer-coarse:h-10"
              onClick={handleOpenRecordTop}
            >
              <CalendarPlus className="size-4" />
              <span>Ghi nhận nghỉ phép</span>
            </Button>

            <Button
              className="gap-1.5 pointer-coarse:h-10"
              onClick={() => {
                setAddUserId(null)
                setAddDialogOpen(true)
              }}
            >
              <Plus className="size-4" />
              <span>Thêm dòng phép</span>
            </Button>
          </div>
        }
      />

      {/* Bộ lọc và Tìm kiếm */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={filter}
          onValueChange={(val) => setFilter(val as LeaveFilter)}
          className="w-full lg:w-auto"
        >
          {/* TabsList mặc định cao cố định h-8: xếp 2 hàng trên điện thoại thì hàng dưới tràn đè ô tìm kiếm,
              nên bỏ chiều cao cố định và cho mỗi tab cao 26px (một hàng vẫn tròn 32px như cũ); màn cảm ứng cao 36px. */}
          <TabsList className="grid w-full grid-cols-2 group-data-horizontal/tabs:h-auto *:data-[slot=tabs-trigger]:h-[26px] pointer-coarse:*:data-[slot=tabs-trigger]:h-9 sm:w-fit sm:grid-cols-4">
            <TabsTrigger value="all">Tất cả ({counts?.all ?? 0})</TabsTrigger>
            <TabsTrigger value="low">Sắp hết phép ({counts?.low ?? 0})</TabsTrigger>
            <TabsTrigger value="none">Chưa nghỉ ngày nào ({counts?.none ?? 0})</TabsTrigger>
            <TabsTrigger value="noleave">Chưa có phép ({counts?.noleave ?? 0})</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Tìm theo tên nhân sự..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Tìm theo tên nhân sự"
              className={cn('pl-8', TOUCH_FIELD)}
            />
          </div>

          <Select
            value={sort}
            onValueChange={(val) => setSort(val as LeaveSort)}
          >
            <SelectTrigger className={cn('w-full sm:w-48', TOUCH_SELECT)} aria-label="Sắp xếp">
              <SelectValue placeholder="Sắp xếp" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="added">Theo thứ tự thêm</SelectItem>
              <SelectItem value="name">Tên A → Z</SelectItem>
              <SelectItem value="remain">Còn lại ít nhất</SelectItem>
              <SelectItem value="used">Đã dùng nhiều nhất</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Bảng dữ liệu hoặc Trạng thái trống */}
      {isLoading ? (
        <div className="rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <p>Đang tải phép năm {year}...</p>
        </div>
      ) : filter === 'noleave' ? (
        // Tab Chưa có phép: các dòng phép chưa được tính phép năm này, rồi tới nhân sự chưa có dòng phép.
        <div className="space-y-3">
          {rows.length > 0 && (
            <>
              <AnnualLeaveTable
                rows={rows}
                year={year}
                onEdit={handleEditRow}
                onRecord={handleRecordRow}
                onDelete={handleDeleteRow}
              />
              <PaginationFooter
                data={data}
                unit="nhân sự"
                onPageChange={(p) => setPaging({ key: filterKey, page: p })}
              />
            </>
          )}
          <MissingLeavePanel
            year={year}
            search={q}
            onAdd={(userId) => {
              setAddUserId(userId)
              setAddDialogOpen(true)
            }}
          />
          {rows.length === 0 && counts?.missing === 0 && (
            <div className="rounded-lg border border-dashed p-12 text-center text-muted-foreground">
              <p>Mọi nhân sự full-time đã có phép năm {year}</p>
            </div>
          )}
        </div>
      ) : counts?.all === 0 ? (
        <div className="rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <p>Chưa có dòng phép năm {year}. Bấm "Thêm dòng phép" để bắt đầu.</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <p>Không có nhân sự phù hợp</p>
        </div>
      ) : (
        <div className="space-y-3">
          <AnnualLeaveTable
            rows={rows}
            year={year}
            onEdit={handleEditRow}
            onRecord={handleRecordRow}
            onDelete={handleDeleteRow}
          />
          <PaginationFooter
            data={data}
            unit="nhân sự"
            onPageChange={(p) => setPaging({ key: filterKey, page: p })}
          />
        </div>
      )}

      {/* Dialog Thêm dòng phép */}
      <AddLeaveRowDialog
        year={year}
        initialUserId={addUserId}
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
      />

      {/* Dialog Ghi nhận nghỉ phép */}
      <RecordLeaveDialog
        rows={recordableRows}
        year={year}
        initialRowId={recordRowId}
        open={recordDialogOpen}
        onOpenChange={setRecordDialogOpen}
      />

      {/* Drawer Chỉnh sửa phép */}
      <LeaveEditSheet
        row={editingRow}
        year={year}
        open={editingRow !== null}
        onOpenChange={(open) => !open && setEditingRow(null)}
      />

      {/* Hộp xác nhận xóa */}
      {deletingRow && (
        <ConfirmDialog
          open={deletingRow !== null}
          title={`Xóa dòng phép năm ${year}?`}
          description={`Dòng phép năm của ${deletingRow.user.name} và số ngày nghỉ các tháng sẽ bị xóa.`}
          confirmLabel="Xóa"
          pending={deleteMutation.isPending}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingRow(null)}
        />
      )}
    </PageContainer>
  )
}
