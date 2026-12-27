import { Megaphone, Pencil, Plus, Undo2, Users } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { PaginationFooter } from '@/components/pagination-footer'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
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

/** Thông báo quan trọng (admin): soạn, sửa, xem ai đã nhận, thu hồi. Nhân sự chưa bấm Đã nhận thì chưa chấm công được. */
export function AnnouncementsPage() {
  const [page, setPage] = useState(1)
  const { data, isPending, isError, error, refetch } = useSentAnnouncements(page)
  const revoke = useRevokeAnnouncement()
  const [creating, setCreating] = useState(false)
  const [viewing, setViewing] = useState<SentAnnouncement | null>(null)
  const [editing, setEditing] = useState<SentAnnouncement | null>(null)
  const [revoking, setRevoking] = useState<SentAnnouncement | null>(null)

  return (
    <PageContainer>
      <PageHeader
        hideTitleOnPhone
        title="Thông báo nhân sự"
        description="Nhân sự phải xem và bấm Đã nhận thì mới chấm công được. Thông báo được lưu ở chuông của người nhận."
        actions={
          <Button className="pointer-coarse:h-11 max-sm:w-full" onClick={() => setCreating(true)}>
            <Plus />
            Tạo thông báo
          </Button>
        }
      />

      {isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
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
        <ul className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/20">
          {data.items.map((a) => (
            <SentRow key={a.id} item={a} onRecipients={() => setViewing(a)} onEdit={() => setEditing(a)} onRevoke={() => setRevoking(a)} />
          ))}
        </ul>
      )}
      <PaginationFooter data={data} unit="thông báo" onPageChange={setPage} />

      <AnnouncementFormDialog open={creating} onOpenChange={setCreating} />
      {editing && <AnnouncementFormDialog key={editing.id} item={editing} open onOpenChange={(open) => !open && setEditing(null)} />}
      <RecipientsDialog key={viewing?.id} item={viewing} onClose={() => setViewing(null)} />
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

function SentRow({
  item,
  onRecipients,
  onEdit,
  onRevoke,
}: {
  item: SentAnnouncement
  onRecipients: () => void
  onEdit: () => void
  onRevoke: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const long = item.content.length > 240 || item.content.split('\n').length > 3
  const done = item.acknowledged >= item.recipients
  return (
    <li className="flex flex-col gap-4 p-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="font-semibold break-words">{item.title}</h3>
        <p className="text-xs text-muted-foreground">
          {item.sender ? `${item.sender} · ` : ''}
          {formatDateTime(item.createdAt)} · Gửi: {rolesLabel(item)}
          {item.editedAt && ` · Đã sửa ${formatDateTime(item.editedAt)}`}
        </p>
        <AnnouncementText text={item.content} className={cn('max-w-[75ch] pt-1', long && !expanded && 'line-clamp-3')} />
        {long && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="text-xs font-medium text-primary hover:underline pointer-coarse:py-2.5"
          >
            {expanded ? 'Thu gọn' : 'Xem hết'}
          </button>
        )}
      </div>
      <div className="w-full shrink-0 space-y-2 lg:w-80">
        <p className="text-sm">
          <span className={cn('font-semibold tabular-nums', done && 'text-emerald-600 dark:text-emerald-400')}>
            {item.acknowledged.toLocaleString('vi-VN')}/{item.recipients.toLocaleString('vi-VN')}
          </span>{' '}
          <span className="text-muted-foreground">người đã nhận</span>
        </p>
        <Progress value={item.recipients ? (item.acknowledged / item.recipients) * 100 : 0} aria-label="Tỉ lệ đã nhận" />
        <div className="flex gap-2 pt-1">
          <Button variant="outline" size="sm" className="flex-auto pointer-coarse:h-11" onClick={onRecipients}>
            <Users />
            Người nhận
          </Button>
          <Button variant="outline" size="sm" className="flex-auto pointer-coarse:h-11" onClick={onEdit}>
            <Pencil />
            Sửa
          </Button>
          <Button variant="outline" size="sm" className="flex-auto pointer-coarse:h-11" onClick={onRevoke}>
            <Undo2 />
            Thu hồi
          </Button>
        </div>
      </div>
    </li>
  )
}
