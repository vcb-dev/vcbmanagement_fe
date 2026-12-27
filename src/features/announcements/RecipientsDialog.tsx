import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getApiErrorMessage } from '@/lib/api-client'
import { formatDateTime } from '@/lib/format'
import { ROLE_LABEL } from '@/lib/user-display'
import type { SentAnnouncement } from './announcements.types'
import { useAnnouncementRecipients } from './use-announcements'

/** Ai chưa nhận, ai đã nhận một thông báo. */
export function RecipientsDialog({ item, onClose }: { item: SentAnnouncement | null; onClose: () => void }) {
  const [tab, setTab] = useState<'waiting' | 'done'>('waiting')
  const { data, isPending, isError, error } = useAnnouncementRecipients(item?.id ?? null)
  const waiting = data?.filter((p) => !p.acknowledgedAt) ?? []
  const done = data?.filter((p) => p.acknowledgedAt) ?? []
  const people = tab === 'waiting' ? waiting : done

  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex flex-col gap-3 overflow-hidden sm:max-w-md">
        <DialogHeader className="pr-10">
          <DialogTitle className="leading-snug">Người nhận</DialogTitle>
          <DialogDescription className="break-words">{item?.title}</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'waiting' | 'done')}>
          <TabsList className="w-full">
            <TabsTrigger value="waiting">Chưa nhận{data ? ` (${waiting.length})` : ''}</TabsTrigger>
            <TabsTrigger value="done">Đã nhận{data ? ` (${done.length})` : ''}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="-mx-4 min-h-40 flex-1 overflow-y-auto overscroll-contain px-4">
          {isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : isError ? (
            <p className="py-8 text-center text-destructive">{getApiErrorMessage(error)}</p>
          ) : people.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">{tab === 'waiting' ? 'Mọi người đã nhận.' : 'Chưa có ai nhận.'}</p>
          ) : (
            <ul className="divide-y">
              {people.map((p) => (
                <li key={p.id} className="flex items-baseline justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{p.department ?? ROLE_LABEL[p.role]}</p>
                  </div>
                  {p.acknowledgedAt && (
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatDateTime(p.acknowledgedAt)}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
