import { FileText, Film, Link2, Loader2, Paperclip, RotateCw, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { fileSizeLabel } from '@/features/leave-requests/leave-request-format'
import { cn } from '@/lib/utils'
import { MAX_LINK_NAME_LENGTH } from './announcements.types'
import { attachmentUrl, FILE_ACCEPT, isBadLink, MAX_FILES, MAX_LINKS, pastedFiles, type LinkRow } from './attachments'
import type { AttachmentUploads, UploadItem } from './use-attachment-uploads'

const PASTE_KEY = typeof navigator !== 'undefined' && /Mac|iP(hone|ad|od)/.test(navigator.userAgent) ? '⌘V' : 'Ctrl+V'
const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')

/**
 * Phần đính kèm trong form thông báo: file (bấm chọn, kéo thả hoặc dán ở bất kỳ đâu trong form) và link. File tải lên ngay khi
 * chọn, có thanh tiến trình từng file.
 */
export function AttachmentsField({
  announcementId,
  uploads,
  links,
  onLinksChange,
}: {
  /** Có khi sửa thông báo, để xem lại ảnh đã gửi. */
  announcementId?: string
  uploads: AttachmentUploads
  links: LinkRow[]
  onLinksChange: (links: LinkRow[]) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const nextKey = useRef(links.length)
  const { items, error } = uploads
  const full = items.length >= MAX_FILES

  // Listener gắn một lần khi form mở; gọi qua ref để luôn dùng danh sách file mới nhất.
  const group = useRef<HTMLDivElement>(null)
  const addFiles = (files: File[]) => {
    uploads.add(files)
    // Dán file lúc đang ở ô soạn, hoặc file bị từ chối: cuộn tới để thấy file vừa thêm và câu báo lỗi.
    requestAnimationFrame(() => group.current?.scrollIntoView({ block: 'nearest' }))
  }
  const add = useRef(addFiles)
  useLayoutEffect(() => {
    add.current = addFiles
  })
  useEffect(() => {
    let depth = 0
    const onPaste = (e: ClipboardEvent) => {
      const files = pastedFiles(e.clipboardData)
      if (!files.length) return
      e.preventDefault()
      add.current(files)
    }
    const onEnter = (e: DragEvent) => {
      if (hasFiles(e) && ++depth) setDragging(true)
    }
    const onLeave = (e: DragEvent) => {
      if (hasFiles(e) && (depth = Math.max(0, depth - 1)) === 0) setDragging(false)
    }
    // Chặn mặc định trên cả trang: thả lệch ra ngoài thì trình duyệt không mở file và làm mất thông báo đang soạn.
    const onOver = (e: DragEvent) => hasFiles(e) && e.preventDefault()
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      add.current(Array.from(e.dataTransfer!.files))
    }
    document.addEventListener('paste', onPaste)
    document.addEventListener('dragenter', onEnter)
    document.addEventListener('dragleave', onLeave)
    document.addEventListener('dragover', onOver)
    document.addEventListener('drop', onDrop)
    return () => {
      document.removeEventListener('paste', onPaste)
      document.removeEventListener('dragenter', onEnter)
      document.removeEventListener('dragleave', onLeave)
      document.removeEventListener('dragover', onOver)
      document.removeEventListener('drop', onDrop)
    }
  }, [])

  const setLink = (key: number, change: Partial<LinkRow>) => onLinksChange(links.map((l) => (l.key === key ? { ...l, ...change } : l)))

  return (
    <div ref={group} role="group" aria-label="Đính kèm" className="scroll-my-4 space-y-2">
      <p className="text-sm font-medium">Đính kèm</p>
      {items.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {items.map((item) => (
            <FileItem
              key={item.key}
              item={item}
              announcementId={announcementId}
              onRemove={() => uploads.remove(item.key)}
              onRetry={() => uploads.retry(item)}
            />
          ))}
        </ul>
      )}
      {links.map((l, i) => (
        <LinkInputs
          key={l.key}
          index={i + 1}
          link={l}
          onChange={(change) => setLink(l.key, change)}
          onRemove={() => onLinksChange(links.filter((x) => x.key !== l.key))}
        />
      ))}
      <input
        ref={input}
        type="file"
        accept={FILE_ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          addFiles(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          disabled={full}
          onClick={() => input.current?.click()}
          className={cn(
            'flex min-h-14 flex-1 items-center gap-3 rounded-lg border border-dashed px-3 py-2 text-left transition-colors',
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
            dragging ? 'border-primary bg-primary/5 dark:bg-primary/10' : 'hover:border-foreground/30 hover:bg-muted/40',
          )}
        >
          <Paperclip className={cn('size-5 shrink-0', dragging ? 'text-primary' : 'text-muted-foreground')} />
          <span className="min-w-0">
            <span className="block text-sm font-medium">
              {dragging ? (
                'Thả file vào đây'
              ) : full ? (
                `Đã đủ ${MAX_FILES} file`
              ) : (
                <>
                  Thêm file<span className="hidden font-normal pointer-fine:inline">: bấm chọn, kéo thả hoặc dán ({PASTE_KEY})</span>
                </>
              )}
            </span>
            <span className="block text-xs text-muted-foreground">Ảnh ≤ 10MB, PDF / Word / Excel / PowerPoint ≤ 25MB, video ≤ 100MB</span>
          </span>
        </button>
        <Button
          type="button"
          variant="outline"
          className="h-11 sm:h-auto"
          disabled={links.length >= MAX_LINKS}
          onClick={() => onLinksChange([...links, { key: nextKey.current++, url: '', name: '' }])}
        >
          <Link2 />
          Thêm link
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

function FileItem({
  item,
  announcementId,
  onRemove,
  onRetry,
}: {
  item: UploadItem
  announcementId?: string
  onRemove: () => void
  onRetry: () => void
}) {
  const percent = Math.round(item.progress * 100)
  const uploading = !item.attachment && !item.error
  return (
    <li className={cn('flex min-w-0 items-center gap-2.5 rounded-lg border p-1.5', item.error && 'border-destructive/50')}>
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground">
        {item.kind === 'image' ? (
          <Thumb file={item.file} src={announcementId && attachmentUrl(announcementId, item.key)} />
        ) : item.kind === 'video' ? (
          <Film className="size-5" />
        ) : (
          <FileText className="size-5" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm" title={item.name}>
          {item.name}
        </span>
        {item.error ? (
          <span role="alert" className="block text-xs break-words text-destructive">
            {item.error}
          </span>
        ) : uploading ? (
          <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
            {percent < 100 ? (
              <>
                <Progress value={percent} aria-label={`Đang tải ${item.name}`} className="flex-1" />
                {percent}%
              </>
            ) : (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Đang lưu…
              </>
            )}
          </span>
        ) : (
          <span className="block text-xs text-muted-foreground tabular-nums">{fileSizeLabel(item.size)}</span>
        )}
      </span>
      {item.error && item.file && (
        <Button type="button" variant="ghost" size="icon" className="size-8 pointer-coarse:size-11" aria-label={`Tải lại ${item.name}`} title="Tải lại" onClick={onRetry}>
          <RotateCw />
        </Button>
      )}
      <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground pointer-coarse:size-11" aria-label={`Bỏ ${item.name}`} title="Bỏ" onClick={onRemove}>
        <X />
      </Button>
    </li>
  )
}

/** Ảnh vừa chọn thì xem ngay từ máy, thu hồi bộ nhớ khi bỏ ra; ảnh đã gửi thì lấy từ máy chủ. */
function Thumb({ file, src }: { file: File | null; src?: string }) {
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    if (img.current) img.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img ref={img} src={file ? undefined : src} alt="" className="size-full object-cover" />
}

function LinkInputs({
  index,
  link,
  onChange,
  onRemove,
}: {
  index: number
  link: LinkRow
  onChange: (change: Partial<LinkRow>) => void
  onRemove: () => void
}) {
  const [touched, setTouched] = useState(false)
  const bad = touched && isBadLink(link)
  // Enter trong ô link không được gửi luôn cả thông báo.
  const noSubmit = (e: React.KeyboardEvent) => e.key === 'Enter' && e.preventDefault()
  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_auto]">
        <Input
          // Không dùng type="url": trình duyệt sẽ tự chặn nút gửi khi link gõ thiếu https://.
          inputMode="url"
          autoCapitalize="none"
          autoFocus={!link.url}
          aria-label={`Link ${index}`}
          aria-invalid={bad}
          placeholder="https://..."
          autoComplete="off"
          className="h-9 pointer-coarse:h-11"
          value={link.url}
          onChange={(e) => onChange({ url: e.target.value })}
          onBlur={() => setTouched(true)}
          onKeyDown={noSubmit}
        />
        <Input
          aria-label={`Tên hiển thị của link ${index}`}
          placeholder="Tên hiển thị (không bắt buộc)"
          autoComplete="off"
          maxLength={MAX_LINK_NAME_LENGTH}
          className="h-9 max-sm:row-start-2 pointer-coarse:h-11"
          value={link.name}
          onChange={(e) => onChange({ name: e.target.value })}
          onBlur={() => setTouched(true)}
          onKeyDown={noSubmit}
        />
        <Button type="button" variant="ghost" size="icon" className="size-9 text-muted-foreground pointer-coarse:size-11" aria-label={`Bỏ link ${index}`} title="Bỏ" onClick={onRemove}>
          <X />
        </Button>
      </div>
      {bad && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          Link chưa đúng, ví dụ https://vienchibao.com
        </p>
      )}
    </div>
  )
}
