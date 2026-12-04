import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PaginationFooter } from '@/components/pagination-footer'
import { Button } from '@/components/ui/button'
import { formatDate, normalizeSearch } from '@/lib/format'
import { useLeaveCandidates } from './use-annual-leaves'

/** Cùng cỡ trang mặc định với bảng phép năm (BE). */
const PAGE_SIZE = 20

interface MissingLeavePanelProps {
  year: number
  /** Từ khoá ở ô tìm kiếm của trang, tìm theo tên hoặc bộ phận, không phân biệt dấu. */
  search: string
  onAdd(userId: string): void
}

/** Nhân sự full-time đang làm chưa có dòng phép năm `year`, ở tab "Chưa có phép". */
export function MissingLeavePanel({ year, search, onAdd }: MissingLeavePanelProps) {
  const { data: candidates = [], isLoading } = useLeaveCandidates(year)

  const shown = useMemo(() => {
    const q = normalizeSearch(search.trim())
    if (!q) return candidates
    return candidates.filter((c) => normalizeSearch(`${c.name} ${c.departmentName ?? ''}`).includes(q))
  }, [candidates, search])

  // Danh sách tải một lần nên cắt trang ở FE. Đổi năm hoặc từ khoá thì về trang 1; trang vượt (vừa thêm dòng) thì lùi về trang cuối.
  const pageKey = `${year}|${search}`
  const [paging, setPaging] = useState({ key: pageKey, page: 1 })
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const page = Math.min(paging.key === pageKey ? paging.page : 1, pageCount)
  const pageItems = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  if (isLoading) {
    return <p className="px-1 text-sm text-muted-foreground">Đang tải nhân sự chưa có dòng phép...</p>
  }
  if (shown.length === 0) return null

  return (
    <section className="rounded-lg border">
      <header className="border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Chưa có dòng phép năm {year} ({shown.length})</h2>
        <p className="text-xs text-muted-foreground">
          Nhân sự full-time đang làm chưa được thêm vào bảng phép năm. Bấm "Thêm dòng phép" để tạo.
        </p>
      </header>
      <ul className="divide-y">
        {pageItems.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{c.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {c.departmentName ?? 'Chưa có bộ phận'}
                {' · '}
                {c.contractStartDate ? (
                  `Đóng BHXH ${formatDate(c.contractStartDate)} · gợi ý ${c.suggestion?.days ?? 0} ngày`
                ) : (
                  <span className="text-amber-600 dark:text-amber-400">Chưa có ngày đóng BHXH</span>
                )}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 gap-1 pointer-coarse:h-9"
              onClick={() => onAdd(c.id)}
            >
              <Plus className="size-3.5" />
              <span>Thêm dòng phép</span>
            </Button>
          </li>
        ))}
      </ul>
      {shown.length > PAGE_SIZE && (
        <PaginationFooter
          data={{ items: pageItems, total: shown.length, page, pageSize: PAGE_SIZE }}
          unit="nhân sự"
          onPageChange={(p) => setPaging({ key: pageKey, page: p })}
          className="border-t px-4 py-2.5"
        />
      )}
    </section>
  )
}
