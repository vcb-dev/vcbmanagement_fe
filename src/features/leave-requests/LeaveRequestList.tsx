import { memo } from 'react'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { LeaveStatusBadge, LeaveTypeIcon } from './LeaveRequestBadges'
import { TYPE_META, durationLabel, lacksOffsiteEnd, periodLabel, routeLabel } from './leave-request-format'
import type { LeaveRequest } from './leave-requests.types'

/**
 * Danh sách đơn dạng thẻ, bấm để xem chi tiết. `showUser` hiện người gửi (màn duyệt);
 * màn của nhân sự thì ẩn vì đều là đơn của chính mình.
 * `hideStatus`: đang lọc một trạng thái thì điện thoại ẩn nhãn trạng thái (thẻ nào cũng giống nhau), nhường chỗ cho tên.
 */
export function LeaveRequestList({
  items,
  selectedId,
  onSelect,
  showUser = false,
  hideStatus = false,
}: {
  items: LeaveRequest[]
  selectedId: string | null
  onSelect: (id: string) => void
  showUser?: boolean
  hideStatus?: boolean
}) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <LeaveRequestRow
          key={item.id}
          item={item}
          selected={item.id === selectedId}
          onSelect={onSelect}
          showUser={showUser}
          hideStatus={hideStatus}
        />
      ))}
    </ul>
  )
}

const LeaveRequestRow = memo(function LeaveRequestRow({
  item,
  selected,
  onSelect,
  showUser,
  hideStatus,
}: {
  item: LeaveRequest
  selected: boolean
  onSelect: (id: string) => void
  showUser: boolean
  hideStatus: boolean
}) {
  return (
    <li className="[contain-intrinsic-size:auto_6.5rem] [content-visibility:auto]">
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(item.id)}
        className={cn(
          'flex w-full gap-3 rounded-xl border p-3.5 text-left',
          'hover:border-primary/50 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          selected ? 'border-primary bg-primary/5 dark:bg-primary/10' : 'border-border/80 bg-card',
        )}
      >
        <LeaveTypeIcon type={item.type} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">
                {showUser ? item.user.name : TYPE_META[item.type].label}
              </span>
              {showUser && (
                <span className="block truncate text-xs text-muted-foreground">
                  {TYPE_META[item.type].label}
                  {item.user.department ? ` · ${item.user.department.name}` : ''}
                </span>
              )}
            </span>
            <span className={cn('shrink-0', hideStatus && 'max-sm:hidden')}>
              <LeaveStatusBadge status={item.status} />
            </span>
          </span>
          <span className="text-xs text-foreground/80 tabular-nums">
            {periodLabel(item)} · {durationLabel(item)}
          </span>
          {lacksOffsiteEnd(item) && (
            <span className="text-xs text-amber-700 dark:text-amber-400">Chưa có giờ kết thúc nên chưa tính giờ</span>
          )}
          <span className="line-clamp-1 text-xs text-muted-foreground">{item.reason}</span>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            Gửi {formatDateTime(item.createdAt)}
            {item.editedAt ? ' · Đã sửa' : ''}
            {item.approver
              ? ` · Người duyệt: ${item.approver.name}`
              : routeLabel(item)
                ? ` · Gửi ${routeLabel(item)}`
                : ''}
          </span>
        </span>
      </button>
    </li>
  )
})
