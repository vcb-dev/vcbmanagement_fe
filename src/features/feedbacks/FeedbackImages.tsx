import { ImageOff } from 'lucide-react'
import { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { FeedbackAttachmentView } from '@/features/part-time/part-time.types'
import { cn } from '@/lib/utils'
import { feedbackImageUrl } from './use-feedbacks'

function Photo({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span className="flex size-full min-h-16 items-center justify-center text-muted-foreground">
        <ImageOff className="size-4" aria-label="Không tải được ảnh" />
      </span>
    )
  }
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className={className} />
}

/** Ảnh kèm feedback hoặc kèm câu trả lời: ảnh thu nhỏ, bấm để xem lớn; bấm ảnh lớn để mở ảnh gốc ở thẻ mới. */
export function FeedbackImages({
  feedbackId,
  attachments,
  className,
}: {
  feedbackId: string
  /** Có thể thiếu khi BE chưa lên bản có ảnh kèm feedback. */
  attachments: FeedbackAttachmentView[] | undefined
  className?: string
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  if (!attachments?.length) return null
  const current = openIndex === null ? null : attachments[openIndex]
  const currentUrl = current && feedbackImageUrl(feedbackId, current.id)

  return (
    <>
      <div className={cn('flex flex-wrap gap-2', className)}>
        {attachments.map((a, i) => (
          <button
            key={a.id}
            type="button"
            aria-label={`Xem ảnh ${i + 1}`}
            onClick={() => setOpenIndex(i)}
            className="size-20 overflow-hidden rounded-lg border bg-muted transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Photo src={feedbackImageUrl(feedbackId, a.id)} alt="" className="size-full object-cover" />
          </button>
        ))}
      </div>

      <Dialog open={current !== null} onOpenChange={(open) => !open && setOpenIndex(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Ảnh đính kèm{attachments.length > 1 ? ` (${(openIndex ?? 0) + 1}/${attachments.length})` : ''}
            </DialogTitle>
            <DialogDescription>Bấm vào ảnh để mở ảnh gốc.</DialogDescription>
          </DialogHeader>
          {currentUrl && (
            <a href={currentUrl} target="_blank" rel="noreferrer" className="flex justify-center rounded-lg bg-muted">
              <Photo
                key={currentUrl}
                src={currentUrl}
                alt={`Ảnh đính kèm ${(openIndex ?? 0) + 1}`}
                className="max-h-[70dvh] max-w-full rounded-lg object-contain"
              />
            </a>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
