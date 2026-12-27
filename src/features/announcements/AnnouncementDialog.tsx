import { Check, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatDateTime } from '@/lib/format'
import { AnnouncementText } from './AnnouncementText'
import { useAcknowledgeAnnouncement, useMyAnnouncements } from './use-announcements'

/**
 * Xem toàn bộ một thông báo và bấm Đã nhận. Nhận xong mà còn thông báo khác chưa nhận thì mở luôn cái tiếp theo, hết thì đóng.
 * `id` null = đóng.
 */
export function AnnouncementDialog({ id, onChange }: { id: string | null; onChange: (id: string | null) => void }) {
  const { data } = useMyAnnouncements()
  const ack = useAcknowledgeAnnouncement()
  const item = data?.find((a) => a.id === id)
  const waiting = data?.filter((a) => !a.acknowledgedAt) ?? []
  const next = waiting.find((a) => a.id !== id)

  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onChange(null)}>
      {item && (
        <DialogContent className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="border-b px-4 pt-4 pr-14 pb-3">
            <DialogTitle className="text-base leading-snug break-words">{item.title}</DialogTitle>
            <DialogDescription className="text-xs">
              {item.sender ? `${item.sender} · ` : ''}
              {formatDateTime(item.createdAt)}
              {item.editedAt && <span className="block">Đã sửa lúc {formatDateTime(item.editedAt)}</span>}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
            <AnnouncementText text={item.content} />
          </div>
          <DialogFooter className="mx-0 mb-0 items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              {item.acknowledgedAt
                ? `Đã nhận lúc ${formatDateTime(item.acknowledgedAt)}`
                : waiting.length > 1
                  ? `Còn ${waiting.length} thông báo chưa nhận`
                  : 'Bấm Đã nhận để chấm công được'}
            </p>
            {item.acknowledgedAt ? (
              <Button
                variant={next ? 'default' : 'outline'}
                className="w-full pointer-coarse:h-11 sm:w-auto"
                onClick={() => onChange(next?.id ?? null)}
              >
                {next ? 'Xem thông báo tiếp theo' : 'Đóng'}
              </Button>
            ) : (
              <Button
                className="w-full pointer-coarse:h-11 sm:w-auto"
                disabled={ack.isPending}
                onClick={() => ack.mutate(item, { onSuccess: () => onChange(next?.id ?? null) })}
              >
                {ack.isPending ? <Loader2 className="animate-spin" /> : <Check />}
                Đã nhận
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
