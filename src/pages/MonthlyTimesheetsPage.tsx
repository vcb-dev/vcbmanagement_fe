import { Award, FileSpreadsheet, Info, RefreshCw, Search, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { MonthNav } from '@/components/month-nav'
import { PageContainer } from '@/components/page-container'
import { PaginationBar } from '@/components/pagination-bar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useDepartments } from '@/features/departments/use-departments'
import { downloadMonthlyExcel } from '@/features/monthly-timesheets/monthly-export'
import {
  MANUAL_FIELDS,
  STATUS_LABEL,
  formatWorkdays,
  isOverLeave,
  leaveBalanceText,
  type ConfirmationStatus,
  type FullTimeTimesheetRow,
  type ManualField,
} from '@/features/monthly-timesheets/monthly-timesheets.types'
import { MonthlyDetailSheet } from '@/features/monthly-timesheets/MonthlyDetailSheet'
import { MonthlySourceDialog } from '@/features/monthly-timesheets/MonthlySourceDialog'
import { MonthlyTimesheetList } from '@/features/monthly-timesheets/MonthlyTimesheetList'
import { MonthlyTimesheetTable } from '@/features/monthly-timesheets/MonthlyTimesheetTable'
import { useFullTimeTimesheets, useUpdateFullTimeTimesheet } from '@/features/monthly-timesheets/use-monthly-timesheets'
import { PERFECT_ATTENDANCE_FILTER } from '@/features/perfect-attendance/perfect-attendance.types'
import { useMediaQuery } from '@/hooks/use-media-query'
import { getApiErrorMessage } from '@/lib/api-client'
import { formatMonth, normalizeSearch, todayYmd } from '@/lib/format'
import { NO_SCROLLBAR } from '@/lib/scroll'
import { displayName } from '@/lib/user-display'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 12
/** Radix Select không nhận giá trị rỗng. */
const ALL = 'all'
const UNASSIGNED = 'unassigned'
const TAB_TRIGGER =
  'h-8 flex-none px-2 after:bg-primary data-active:text-primary data-active:hover:text-primary dark:data-active:text-primary'
const STATUS_TABS: ConfirmationStatus[] = ['confirmed', 'pending', 'disputed']

const EXTRA_FILTERS: { value: string; label: string; match: (r: FullTimeTimesheetRow) => boolean }[] = [
  { value: 'overtime', label: 'Có tăng ca', match: (r) => r.overtimeWorkdays > 0 },
  { value: 'missing', label: 'Có thiếu in/out', match: (r) => r.missingPunchCount > 0 },
  { value: 'late', label: 'Có đi muộn', match: (r) => r.lateMinutes > 0 },
  { value: 'excused', label: 'Có xin phép', match: (r) => r.excusedWorkdays > 0 },
  { value: 'leave', label: 'Có nghỉ phép', match: (r) => r.leaveWorkdays > 0 },
  { value: 'no-leave-balance', label: 'Chưa có phép năm', match: (r) => !r.leave },
  { value: 'over-leave', label: 'Nghỉ quá phép năm', match: isOverLeave },
]

/** Tháng này có số liệu gì không: công (máy, làm online 80% lương, lễ, phép), tăng ca, xin phép, thiếu chấm hoặc đi muộn. */
const hasMonthData = (r: FullTimeTimesheetRow) =>
  r.totalWorkdays > 0 ||
  r.machineWorkdays > 0 ||
  r.overtimeWorkdays > 0 ||
  r.sundayOvertimeWorkdays > 0 ||
  r.excusedWorkdays > 0 ||
  r.missingPunchCount > 0 ||
  r.lateMinutes > 0 ||
  r.lateCount > 0

const updatedAt = (time: number) =>
  new Date(time).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** Chốt công tháng. Trang khác mở sẵn tháng và bộ lọc bổ sung qua URL (chỉ đọc lúc mở): `?month=2026-12&filter=perfect-attendance`. */
export function MonthlyTimesheetsPage() {
  // Bấm link từ chuông thông báo khi đang ở trang này thì dựng lại trang.
  const { key } = useLocation()
  return <MonthlyTimesheetsView key={key} />
}

function MonthlyTimesheetsView() {
  const [params] = useSearchParams()
  const currentMonth = todayYmd().slice(0, 7)
  const [month, setMonth] = useState(() => {
    const initial = params.get('month')
    return initial && /^\d{4}-(0[1-9]|1[0-2])$/.test(initial) && initial <= currentMonth ? initial : currentMonth
  })
  const [tab, setTab] = useState<string>(ALL)
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState(ALL)
  const [extra, setExtra] = useState(() => EXTRA_FILTERS.find((f) => f.value === params.get('filter'))?.value ?? ALL)
  /** Nút lọc nhanh Đạt chuyên cần, dùng chung được với mọi bộ lọc khác. */
  const [perfectOnly, setPerfectOnly] = useState(() => params.get('filter') === PERFECT_ATTENDANCE_FILTER)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<{ id: string; focus?: 'overtime' } | null>(null)
  const [showSource, setShowSource] = useState(false)
  /** Điện thoại: danh sách gọn, bấm một người để xem và sửa trong chi tiết, thay cho bảng nhiều cột. */
  const wide = useMediaQuery('(min-width: 640px)')

  const { data: report, isPending, isError, error, refetch, isFetching, dataUpdatedAt } = useFullTimeTimesheets(month)
  const { data: departments = [] } = useDepartments()
  const update = useUpdateFullTimeTimesheet(month)
  const rows = useMemo(() => report?.rows ?? [], [report])
  const perfectCount = useMemo(() => rows.filter((r) => r.perfectAttendance).length, [rows])

  const filtered = useMemo(() => {
    const q = normalizeSearch(query.trim())
    const extraFilter = EXTRA_FILTERS.find((f) => f.value === extra)
    const matched = rows.filter((row) => {
      const matchesText = !q || normalizeSearch(`${displayName(row.user)} ${row.user.email}`).includes(q)
      const matchesDepartment =
        department === ALL || (department === UNASSIGNED ? !row.department : row.department?.id === department)
      const matchesTab = tab === ALL || row.confirmationStatus === tab
      const matchesPerfect = !perfectOnly || !!row.perfectAttendance
      return matchesText && matchesDepartment && matchesTab && matchesPerfect && (!extraFilter || extraFilter.match(row))
    })
    // Người có số liệu trong tháng lên trên, người toàn số 0 xuống dưới; trong mỗi nhóm giữ thứ tự tên (sort ổn định).
    return matched.sort((a, b) => Number(hasMonthData(b)) - Number(hasMonthData(a)))
  }, [rows, query, department, tab, extra, perfectOnly])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const selectedRow = selected && rows.find((r) => r.id === selected.id)

  /** Đổi bộ lọc thì quay về trang đầu. */
  function resetPageAfter(change: () => void) {
    change()
    setPage(1)
  }

  /** Bộ lọc đang dùng, ghi vào đầu file Excel để biết file gồm những ai. */
  function filterLabels(): string[] {
    const labels: string[] = []
    if (tab !== ALL) labels.push(STATUS_LABEL[tab as ConfirmationStatus])
    if (department === UNASSIGNED) labels.push('Chưa gán bộ phận')
    else if (department !== ALL) labels.push(departments.find((d) => d.id === department)?.name ?? 'Bộ phận đã chọn')
    if (perfectOnly) labels.push('Đạt chuyên cần')
    const extraFilter = EXTRA_FILTERS.find((f) => f.value === extra)
    if (extraFilter) labels.push(extraFilter.label)
    if (query.trim()) labels.push(`tìm "${query.trim()}"`)
    return labels
  }

  function exportExcel() {
    if (!report || filtered.length === 0) return
    downloadMonthlyExcel(report, filtered, filterLabels())
    toast.success(`Đã xuất Excel chốt công ${formatMonth(month).toLowerCase()}: ${filtered.length} nhân sự`)
  }

  function saveCell(row: FullTimeTimesheetRow, field: ManualField, value: number) {
    const name = MANUAL_FIELDS.find((f) => f.field === field)!.short.toLowerCase()
    return update
      .mutateAsync({ id: row.id, input: { [field]: value } })
      .then((saved) => {
        const text = `Đã lưu ${name} của ${displayName(row.user)}: ${formatWorkdays(value)}`
        // Công phép tự trừ vào phép năm: báo luôn số còn lại, nghỉ quá thì cảnh báo.
        if (field !== 'leaveDays' || !saved.leave) return toast.success(text)
        const balance = `${text}. ${leaveBalanceText(saved.leave)}`
        return isOverLeave(saved) ? toast.warning(balance) : toast.success(balance)
      })
      .catch((err: unknown) => toast.error(getApiErrorMessage(err)))
  }

  return (
    <PageContainer>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Chốt công {formatMonth(month).toLowerCase()}</h2>
          {report && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <RefreshCw className={isFetching ? 'size-3 animate-spin' : 'size-3'} />
              {report.monthEnded ? 'Tháng đã kết thúc.' : 'Tháng đang chạy, số liệu tự cập nhật theo chấm công.'} Tải lúc{' '}
              {updatedAt(dataUpdatedAt)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <MonthNav month={month} max={currentMonth} onChange={(next) => resetPageAfter(() => setMonth(next))} />
          <Button variant="outline" onClick={() => setShowSource(true)}>
            <Info />
            Nguồn dữ liệu
          </Button>
          <Button
            disabled={!report || filtered.length === 0}
            onClick={exportExcel}
            title={`Xuất ${filtered.length} nhân sự đang hiện (theo bộ lọc) ra file Excel`}
          >
            <FileSpreadsheet />
            Xuất Excel
          </Button>
        </div>
      </div>

      <Card className="gap-0 py-0">
        {/* Tab và bộ lọc chung một hàng. Hẹp không đủ chỗ thì bộ lọc lên trên (wrap-reverse) để tab vẫn sát đường kẻ.
            Điện thoại: tab giữ một dòng, vuốt ngang để xem tab còn lại (đệm dưới nằm trong khung cuộn để gạch chân không bị cắt). */}
        <div className="flex flex-wrap-reverse items-center justify-between gap-x-4 gap-y-2 border-b px-3 pt-2 sm:pb-[5px]">
          <Tabs value={tab} onValueChange={(next) => resetPageAfter(() => setTab(next))} className="max-w-full min-w-0">
            <TabsList
              variant="line"
              className={cn(
                'max-w-full justify-start gap-y-1.5 overflow-x-auto pb-[5px] group-data-horizontal/tabs:h-auto',
                'sm:flex-wrap sm:overflow-visible sm:pb-[3px]',
                NO_SCROLLBAR,
              )}
            >
              <TabsTrigger value={ALL} className={TAB_TRIGGER}>
                Tất cả
              </TabsTrigger>
              {STATUS_TABS.map((status) => (
                <TabsTrigger key={status} value={status} className={TAB_TRIGGER}>
                  {STATUS_LABEL[status]}
                  {report && status !== 'confirmed' && report.summary[status] > 0 && (
                    <Badge
                      variant="secondary"
                      className={
                        status === 'disputed'
                          ? 'h-4 bg-destructive/10 px-1.5 text-destructive tabular-nums'
                          : 'h-4 bg-amber-500/10 px-1.5 text-amber-700 tabular-nums dark:text-amber-400'
                      }
                    >
                      {report.summary[status]}
                    </Badge>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {/* Điện thoại: ô tìm hết hàng, các ô chọn chia đôi hàng, đủ rộng mà không chiếm nhiều dòng. */}
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button
              variant="outline"
              aria-pressed={perfectOnly}
              onClick={() => resetPageAfter(() => setPerfectOnly((on) => !on))}
              title={perfectOnly ? 'Bỏ lọc đạt chuyên cần' : 'Chỉ xem nhân sự đạt chuyên cần'}
              className={cn(
                'col-span-2 max-sm:order-last',
                perfectOnly &&
                  'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/15 hover:text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-300 dark:hover:bg-emerald-400/15 dark:hover:text-emerald-300',
              )}
            >
              <Award className="text-emerald-700 dark:text-emerald-400" />
              Đạt chuyên cần
              {report?.monthEnded && <span className="font-normal tabular-nums opacity-80">{perfectCount}</span>}
            </Button>
            <div className="relative col-span-2 min-w-44 flex-1 sm:w-44 sm:flex-none">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => resetPageAfter(() => setQuery(e.target.value))}
                placeholder="Tìm tên, email…"
                aria-label="Tìm nhân sự chốt công"
                className="pl-9"
              />
            </div>
            <Select value={department} onValueChange={(next) => resetPageAfter(() => setDepartment(next))}>
              <SelectTrigger aria-label="Lọc theo bộ phận" className="w-full min-w-0 sm:w-fit sm:min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Tất cả bộ phận</SelectItem>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
                <SelectItem value={UNASSIGNED}>Chưa gán bộ phận</SelectItem>
              </SelectContent>
            </Select>
            <Select value={extra} onValueChange={(next) => resetPageAfter(() => setExtra(next))}>
              <SelectTrigger aria-label="Lọc bổ sung" className="w-full min-w-0 sm:w-fit sm:min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Tất cả dữ liệu</SelectItem>
                {EXTRA_FILTERS.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isPending ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : isError && !report ? (
          <p className="py-12 text-center text-sm text-destructive">
            {getApiErrorMessage(error)}{' '}
            <button type="button" className="underline" onClick={() => void refetch()}>
              Thử lại
            </button>
          </p>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-14 text-center">
            <Users className="size-8 text-muted-foreground/60" />
            <p className="text-sm text-muted-foreground">
              {rows.length === 0
                ? 'Tháng này chưa có nhân sự full-time nào.'
                : perfectOnly && !report.monthEnded
                  ? 'Tháng chưa kết thúc nên chưa xét chuyên cần.'
                  : 'Không có nhân sự phù hợp. Thử đổi từ khoá hoặc bộ lọc.'}
            </p>
          </div>
        ) : !wide ? (
          <MonthlyTimesheetList
            rows={pageRows}
            standardWorkdays={report.standardWorkdays}
            salesStandardWorkdays={report.salesStandardWorkdays}
            onSelect={(id) => setSelected({ id })}
          />
        ) : (
          <MonthlyTimesheetTable
            rows={pageRows}
            standardWorkdays={report.standardWorkdays}
            salesStandardWorkdays={report.salesStandardWorkdays}
            onSelect={(id, focus) => setSelected({ id, focus })}
            onSave={saveCell}
          />
        )}

        {filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-3 py-2 text-xs text-muted-foreground">
            <span>
              Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} trong{' '}
              {filtered.length} nhân sự
            </span>
            <p className="hidden min-w-0 flex-1 text-center xl:block">
              Bấm vào ô của nhóm Quản lý nhập để sửa · Xin phép và tăng ca (giờ) không cộng vào tổng công
            </p>
            <PaginationBar page={currentPage} pageCount={pageCount} onChange={setPage} />
          </div>
        )}
      </Card>

      {selectedRow && report && (
        <MonthlyDetailSheet
          key={selectedRow.id}
          month={report.month}
          standardWorkdays={report.standardWorkdays}
          row={selectedRow}
          focus={selected?.focus}
          onClose={() => setSelected(null)}
        />
      )}
      {showSource && <MonthlySourceDialog onClose={() => setShowSource(false)} />}
    </PageContainer>
  )
}
