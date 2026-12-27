import { Check, Megaphone, MoreHorizontal, Pencil, Plus, Undo2, Users } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { PaginationFooter } from '@/components/pagination-footer'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { announcementPreview } from '@/features/announcements/announcement-format'
import { AnnouncementAttachments } from '@/features/announcements/AnnouncementAttachments'
import { AnnouncementFormDialog } from '@/features/announcements/AnnouncementFormDialog'
import { AnnouncementText } from '@/features/announcements/AnnouncementText'
import type { SentAnnouncement } from '@/features/announcements/announcements.types'
import { RecipientsDialog } from '@/features/announcements/RecipientsDialog'
import { useRevokeAnnouncement, useSentAnnouncements } from '@/features/announcements/use-announcements'
import { getApiErrorMessage } from '@/lib/api-client'
import { formatDateTime } from '@/lib/format'
import { ROLE_LABEL, ROLE_OPTIONS } from '@/lib/user-display'
import { cn } from '@/lib/utils'

const rolesLabel = (a: SentAnnouncement) =>
  a.roles.length === ROLE_OPTIONS.length
    ? 'Tất cả nhân sự'
    : ROLE_OPTIONS.filter((r) => a.roles.includes(r))
        .map((r) => ROLE_LABEL[r])
        .join(', ')

const MENU_ITEM = 'px-2 py-1.5 pointer-coarse:py-2.5'

/** Thông báo quan trọng (admin): soạn, sửa, xem ai đã nhận, thu hồi. Nhân sự chưa bấm Đã nhận thì chưa chấm công được. */
export function AnnouncementsPage() {
  const [page, setPage] = useState(1)
  const { data, isPending, isError, error, refetch } = useSentAnnouncements(page)
  const revoke = useRevokeAnnouncement()
  const [creating, setCreating] = useState(false)
  const [viewing, setViewing] = useState<SentAnnouncement | null>(null)
  const [listing, setListing] = useState<SentAnnouncement | null>(null)
  const [editing, setEditing] = useState<SentAnnouncement | null>(null)
  const [revoking, setRevoking] = useState<SentAnnouncement | null>(null)

  return (
    <PageContainer>
      <PageHeader
        hideTitleOnPhone
        title="Thông báo nhân sự"
        description="Nhân sự phải đọc hết và bấm Đã nhận thì mới chấm công được. Thông báo được lưu ở chuông của người nhận."
        actions={
          <Button className="pointer-coarse:h-11 max-sm:w-full" onClick={() => setCreating(true)}>
            <Plus />
            Tạo thông báo
          </Button>
        }
      />

      {isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : isError ? (
        <p className="py-10 text-center text-sm text-destructive">
          {getApiErrorMessage(error)}{' '}
          <button type="button" className="underline" onClick={() => void refetch()}>
            Thử lại
          </button>
        </p>
      ) : data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-14 text-center text-sm text-muted-foreground">
          <Megaphone className="size-6" />
          Chưa gửi thông báo nào.
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          {data.items.map((a) => (
            <SentRow
              key={a.id}
              item={a}
              onView={() => setViewing(a)}
              onRecipients={() => setListing(a)}
              onEdit={() => setEditing(a)}
              onRevoke={() => setRevoking(a)}
            />
          ))}
        </ul>
      )}
      <PaginationFooter data={data} unit="thông báo" onPageChange={setPage} />

      <AnnouncementFormDialog open={creating} onOpenChange={setCreating} />
      {editing && <AnnouncementFormDialog key={editing.id} item={editing} open onOpenChange={(open) => !open && setEditing(null)} />}
      <ContentDialog item={viewing} onClose={() => setViewing(null)} />
      <RecipientsDialog key={listing?.id} item={listing} onClose={() => setListing(null)} />
      <ConfirmDialog
        open={!!revoking}
        title="Thu hồi thông báo?"
        description={`"${revoking?.title ?? ''}" sẽ bị xoá khỏi chuông của mọi người và không còn chặn chấm công. Không khôi phục lại được.`}
        confirmLabel="Thu hồi"
        pending={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking.id, { onSettled: () => setRevoking(null) })}
        onCancel={() => setRevoking(null)}
      />
    </PageContainer>
  )
}

/**
 * Một thông báo đã gửi, gọn trong hai dòng: bấm vào để xem đủ nội dung, bấm số đã nhận để xem từng người, thao tác còn lại ở menu.
 */
function SentRow({
  item,
  onView,
  onRecipients,
  onEdit,
  onRevoke,
}: {
  item: SentAnnouncement
  onView: () => void
  onRecipients: () => void
  onEdit: () => void
  onRevoke: () => void
}) {
  const done = item.acknowledged >= item.recipients
  const count = `${item.acknowledged.toLocaleString('vi-VN')}/${item.recipients.toLocaleString('vi-VN')}`
  return (
    <li className="flex items-center gap-1 pr-2 transition-colors hover:bg-muted/40 sm:gap-3">
      <button
        type="button"
        onClick={onView}
        className="min-w-0 flex-1 py-3 pl-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="flex items-baseline gap-2 text-sm">
          <span className="truncate font-medium sm:max-w-[60%] sm:shrink-0">{item.title}</span>
          <span className="hidden min-w-0 flex-1 truncate text-muted-foreground sm:block">{announcementPreview(item.content)}</span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {formatDateTime(item.createdAt)} · {rolesLabel(item)}
          {item.editedAt && ' · Đã sửa'}
          {item.attachments?.length > 0 && ` · ${item.attachments.length} đính kèm`}
        </span>
      </button>
      <button
        type="button"
        onClick={onRecipients}
        aria-label={`${count} người đã nhận, xem danh sách`}
        className="flex h-9 w-22 shrink-0 flex-col justify-center gap-1.5 rounded-md px-2 text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:w-32 pointer-coarse:h-11"
      >
        <span className="flex items-center gap-1 whitespace-nowrap">
          {done && <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />}
          <span className={cn('font-medium tabular-nums', done && 'text-emerald-600 dark:text-emerald-400')}>{count}</span>
          <span className="hidden text-muted-foreground sm:inline">đã nhận</span>
        </span>
        {!done && <Progress value={(item.acknowledged / item.recipients) * 100} aria-hidden />}
      </button>
      {/* modal={false}: mở hộp thoại từ menu mà không bị menu khoá chuột của trang. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground pointer-coarse:size-11" aria-label={`Thao tác: ${item.title}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem className={MENU_ITEM} onSelect={onRecipients}>
            <Users />
            Người nhận
          </DropdownMenuItem>
          <DropdownMenuItem className={MENU_ITEM} onSelect={onEdit}>
            <Pencil />
            Sửa
          </DropdownMenuItem>
          <DropdownMenuItem className={MENU_ITEM} variant="destructive" onSelect={onRevoke}>
            <Undo2 />
            Thu hồi
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

/** Xem đủ nội dung một thông báo đã gửi, đúng như người nhận thấy. */
function ContentDialog({ item, onClose }: { item: SentAnnouncement | null; onClose: () => void }) {
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      {item && (
        <DialogContent className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="border-b px-4 pt-4 pr-14 pb-3">
            <DialogTitle className="leading-snug break-words">{item.title}</DialogTitle>
            <DialogDescription className="text-xs">
              {item.sender ? `${item.sender} · ` : ''}
              {formatDateTime(item.createdAt)} · {rolesLabel(item)}
              {item.editedAt && <span className="block">Đã sửa lúc {formatDateTime(item.editedAt)}</span>}
            </DialogDescription>
          </DialogHeader>
          <div tabIndex={0} role="region" aria-label="Nội dung thông báo" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 outline-none">
            <AnnouncementText text={item.content} />
            <AnnouncementAttachments announcementId={item.id} items={item.attachments} />
          </div>
        </DialogContent>
      )}
    </Dialog>
  )
}
