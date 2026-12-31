import { Download, ExternalLink, FileSpreadsheet, FileText, Link2, Presentation } from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { fileSizeLabel } from '@/features/leave-requests/leave-request-format'
import { mediaKeys } from './announcement-format'
import { AnnouncementText } from './AnnouncementText'
import type { AnnouncementAttachment } from './announcements.types'
import { attachmentUrl } from './attachments'
import { ImageViewer } from './ImageViewer'

/**
 * Toàn bộ thông báo cho người đọc: chữ, ảnh / video ở đúng chỗ người soạn đặt, rồi tới phần đính kèm còn lại. Bấm vào ảnh thì
 * xem lớn ngay trên trang (`ImageViewer`), chuyển được qua các ảnh khác của thông báo theo đúng thứ tự hiện.
 */
export function AnnouncementBody({ item }: { item: { id: string; content: string; attachments?: AnnouncementAttachment[] } }) {
  const inline = mediaKeys(item.content)
  const rest = item.attachments?.filter((a) => !inline.has(a.id)) ?? []
  const [openImage, setOpenImage] = useState<string | null>(null)
  const images = [...[...inline].map((id) => item.attachments?.find((a) => a.id === id)), ...rest]
    .filter((a) => a?.kind === 'image')
    .map((a) => ({ id: a!.id, name: a!.name, src: attachmentUrl(item.id, a!.id) }))
  return (
    <>
      <AnnouncementText
        text={item.content}
        renderMedia={(id) => {
          const media = item.attachments?.find((a) => a.id === id)
          return (
            media && (
              <div className="my-3">
                <Media item={media} announcementId={item.id} onOpenImage={setOpenImage} />
              </div>
            )
          )
        }}
      />
      <Attachments announcementId={item.id} items={rest} onOpenImage={setOpenImage} />
      <ImageViewer images={images} openId={openImage} onChange={setOpenImage} />
    </>
  )
}

/** Đính kèm ở cuối: ảnh và video hiện ngay, file và link là từng dòng bấm để mở. */
function Attachments({
  announcementId,
  items,
  onOpenImage,
}: {
  announcementId: string
  items: AnnouncementAttachment[]
  onOpenImage: (id: string) => void
}) {
  if (!items.length) return null
  const media = items.filter((a) => a.kind === 'image' || a.kind === 'video')
  const rows = items.filter((a) => a.kind === 'file' || a.kind === 'link')
  return (
    <div role="group" aria-label="Đính kèm" className="mt-4 space-y-3">
      {media.map((a) => (
        <Media key={a.id} item={a} announcementId={announcementId} onOpenImage={onOpenImage} />
      ))}
      {rows.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {rows.map((a) => (
            <li key={a.id}>
              <Row item={a} announcementId={announcementId} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Giữ sẵn chỗ theo tỉ lệ thật để nội dung không xô lúc ảnh tải xong. Không mở được (máy không hỗ trợ kiểu video) thì hiện dòng tải về. */
function Media({
  item,
  announcementId,
  onOpenImage,
}: {
  item: AnnouncementAttachment
  announcementId: string
  onOpenImage: (id: string) => void
}) {
  const [failed, setFailed] = useState(false)
  const src = attachmentUrl(announcementId, item.id)
  if (failed) {
    return (
      <div className="rounded-lg border">
        <Row item={item} announcementId={announcementId} />
      </div>
    )
  }
  const size = item.width && item.height ? { width: item.width, height: item.height } : {}
  if (item.kind === 'video') {
    return (
      <video
        {...size}
        src={src}
        controls
        playsInline
        preload="metadata"
        aria-label={item.name}
        onError={() => setFailed(true)}
        className="h-auto max-h-[60dvh] w-full rounded-lg bg-black"
      />
    )
  }
  return (
    <button
      type="button"
      aria-label={`Xem ảnh ${item.name}`}
      onClick={() => onOpenImage(item.id)}
      className="block w-full cursor-zoom-in rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <img {...size} src={src} alt={item.name} onError={() => setFailed(true)} className="mx-auto h-auto max-w-full rounded-lg bg-muted" />
    </button>
  )
}

const FILE_ICONS: [RegExp, ComponentType<{ className?: string }>, string][] = [
  [/\.pdf$/i, FileText, 'text-red-600 dark:text-red-400'],
  [/\.xlsx?$/i, FileSpreadsheet, 'text-emerald-600 dark:text-emerald-400'],
  [/\.pptx?$/i, Presentation, 'text-orange-600 dark:text-orange-400'],
  [/\.docx?$/i, FileText, 'text-blue-600 dark:text-blue-400'],
]

function Row({ item, announcementId }: { item: AnnouncementAttachment; announcementId: string }) {
  const link = item.kind === 'link'
  const [, Icon, color] = link ? [null, Link2, 'text-primary'] : (FILE_ICONS.find(([ext]) => ext.test(item.name)) ?? [null, FileText, 'text-muted-foreground'])
  // PDF và link mở xem ngay, loại khác trình duyệt không xem được nên tải về.
  const opens = link || item.mimeType === 'application/pdf'
  const Action = opens ? ExternalLink : Download
  const href = link ? (item.url ?? '') : attachmentUrl(announcementId, item.id, !opens)
  const detail = link ? (item.name === item.url ? null : hostOf(href)) : fileSizeLabel(item.sizeBytes ?? 0)
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="flex min-h-12 items-center gap-3 px-3 py-2 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <Icon className={`size-5 shrink-0 ${color}`} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-medium break-words">{item.name}</span>
        {detail && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
      </span>
      <Action className="size-4 shrink-0 text-muted-foreground" aria-label={opens ? 'Mở' : 'Tải về'} />
    </a>
  )
}

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
