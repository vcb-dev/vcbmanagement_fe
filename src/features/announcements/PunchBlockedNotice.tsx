import { Megaphone } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { AnnouncementDialog } from './AnnouncementDialog'
import type { MyAnnouncement } from './announcements.types'

/** Ở thẻ chấm công: còn thông báo quan trọng chưa nhận thì chưa chấm công được, mở xem ngay tại đây. */
export function PunchBlockedNotice({ unread }: { unread: MyAnnouncement[] }) {
  const [viewing, setViewing] = useState<string | null>(null)
  return (
    <>
      {unread.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
          <Megaphone className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0 flex-1 basis-48">
            <p className="font-medium">
              {unread.length > 1 ? `Bạn có ${unread.length} thông báo quan trọng chưa nhận` : 'Bạn có thông báo quan trọng chưa nhận'}
            </p>
            <p className="line-clamp-2 text-xs text-muted-foreground">Đọc hết và bấm Đã nhận rồi mới chấm công được.</p>
          </div>
          <Button className="pointer-coarse:h-11 max-sm:w-full" onClick={() => setViewing(unread[0].id)}>
            Xem thông báo
          </Button>
        </div>
      )}
      <AnnouncementDialog id={viewing} onChange={setViewing} />
    </>
  )
}
