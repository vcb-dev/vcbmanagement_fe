import { FileText, ImagePlus, Upload, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { cn } from '@/lib/utils'
import { MAX_ATTACHMENTS, MAX_ATTACHMENT_MB, fileSizeLabel } from './leave-request-format'

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const IMAGE_ACCEPT = { types: IMAGE_TYPES, ext: /\.(jpe?g|png|webp)$/i, label: 'ảnh JPEG / PNG / WebP', noun: 'ảnh' }
const FILE_ACCEPT = {
  types: [...IMAGE_TYPES, 'application/pdf'],
  ext: /\.(jpe?g|png|webp|pdf)$/i,
  label: 'ảnh JPEG / PNG / WebP hoặc PDF',
  noun: 'file',
}
const MAX_BYTES = MAX_ATTACHMENT_MB * 1024 * 1024
const PASTE_KEY = typeof navigator !== 'undefined' && /Mac|iP(hone|ad|od)/.test(navigator.userAgent) ? '⌘V' : 'Ctrl+V'

/** Một số ứng dụng kéo file sang không kèm mimetype, khi đó xét theo đuôi file. */
const isAcceptedBy = (accept: typeof FILE_ACCEPT, f: File) => (f.type ? accept.types.includes(f.type) : accept.ext.test(f.name))

const hasFiles = (dt: DataTransfer | null) => !!dt && Array.from(dt.types).includes('Files')

/** Ảnh chụp màn hình dán vào thường tên "image.png" giống nhau: đặt lại theo giờ dán cho dễ phân biệt. */
function renamePasted(files: File[]): File[] {
  const now = new Date()
  const stamp = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join('-')
  return files.map((f, i) => {
    if (f.name && !/^image\.\w+$/i.test(f.name)) return f
    const ext = f.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
    return new File([f], `Ảnh dán ${stamp}${i > 0 ? `-${i + 1}` : ''}.${ext}`, { type: f.type })
  })
}

/** File trong clipboard: ưu tiên `files`, trình duyệt cũ chỉ có qua `items`. */
function clipboardFiles(dt: DataTransfer): File[] {
  if (dt.files.length) return Array.from(dt.files)
  return Array.from(dt.items)
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((f): f is File => !!f)
}

function isTextField(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true
  return el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'file'].includes(el.type)
}

/** Gán link xem trước thẳng vào thẻ img và thu hồi khi bỏ file, để không giữ ảnh trong bộ nhớ. */
function ImageThumb({ file }: { file: File }) {
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (img.current) img.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img ref={img} alt="" className="size-9 shrink-0 rounded bg-muted object-cover" />
}

/**
 * Đính kèm file (đơn xin phép) hoặc chỉ ảnh (feedback, `imageOnly`): bấm để chọn, dán (Ctrl/⌘+V) ở bất kỳ đâu trong form, hoặc kéo thả vào cửa sổ.
 * Chỉ lắng nghe khi đang hiện (form đang mở). Dán vào ô chữ mà clipboard có chữ thì để ô chữ nhận như thường.
 * Form nằm sẵn trên trang (ô trả lời feedback) thì truyền `scope` để chỉ nhận dán / thả trong form đó.
 */
export function AttachmentDropzone({
  files,
  onChange,
  onError,
  disabled,
  max = MAX_ATTACHMENTS,
  imageOnly = false,
  compact = false,
  scope,
}: {
  files: File[]
  onChange: (files: File[]) => void
  /** Báo lỗi bằng tiếng Việt; null khi lần thêm gần nhất hợp lệ. */
  onError: (message: string | null) => void
  disabled?: boolean
  /** Số file còn thêm được (sửa đơn: trừ các file đã có trên đơn). */
  max?: number
  /** Chỉ nhận ảnh, không nhận PDF. */
  imageOnly?: boolean
  /** Nút nhỏ thay cho ô kéo thả lớn. */
  compact?: boolean
  /** Phần tử nhận dán / kéo thả; mặc định là cả trang. */
  scope?: RefObject<HTMLElement | null>
}) {
  const accept = imageOnly ? IMAGE_ACCEPT : FILE_ACCEPT
  const isAccepted = (f: File) => isAcceptedBy(accept, f)
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const full = files.length >= max

  function add(incoming: File[]) {
    if (disabled || incoming.length === 0) return
    const wrongType = incoming.find((f) => !isAccepted(f))
    const tooBig = incoming.find((f) => isAccepted(f) && f.size > MAX_BYTES)
    const valid = incoming.filter((f) => isAccepted(f) && f.size <= MAX_BYTES)
    const room = max - files.length
    if (wrongType) onError(`"${wrongType.name}" không phải ${accept.label}`)
    else if (tooBig) onError(`File "${tooBig.name}" lớn hơn ${MAX_ATTACHMENT_MB}MB`)
    else if (valid.length > room) onError(`Đính kèm tối đa ${MAX_ATTACHMENTS} ${accept.noun}`)
    else onError(null)
    if (valid.length && room > 0) onChange([...files, ...valid.slice(0, room)])
  }

  // Listener gắn một lần ở document (hoặc `scope`); gọi qua ref để luôn dùng danh sách file mới nhất.
  const addRef = useRef(add)
  useLayoutEffect(() => {
    addRef.current = add
  })

  useEffect(() => {
    const target = (scope?.current ?? document) as Document
    let depth = 0
    const onPaste = (e: ClipboardEvent) => {
      const dt = e.clipboardData
      if (!dt) return
      const pasted = clipboardFiles(dt)
      if (!pasted.length) return
      if (isTextField(e.target) && Array.from(dt.types).includes('text/plain')) return
      e.preventDefault()
      addRef.current(renamePasted(pasted))
    }
    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      depth += 1
      setDragging(true)
    }
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    // Chặn mặc định để thả file lệch ra ngoài ô không làm trình duyệt mở file và mất form đang điền.
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      addRef.current(Array.from(e.dataTransfer!.files))
    }
    target.addEventListener('paste', onPaste)
    target.addEventListener('dragenter', onDragEnter)
    target.addEventListener('dragleave', onDragLeave)
    target.addEventListener('dragover', onDragOver)
    target.addEventListener('drop', onDrop)
    return () => {
      target.removeEventListener('paste', onPaste)
      target.removeEventListener('dragenter', onDragEnter)
      target.removeEventListener('dragleave', onDragLeave)
      target.removeEventListener('dragover', onDragOver)
      target.removeEventListener('drop', onDrop)
    }
  }, [scope])

  return (
    <div className="space-y-2">
      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}-${i}`} className="flex items-center gap-2.5 rounded-md border p-1.5 pr-2 text-xs">
              {f.type.startsWith('image/') ? (
                <ImageThumb file={f} />
              ) : (
                <span className="flex size-9 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
                  <FileText className="size-4" />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">{fileSizeLabel(f.size)}</span>
              <button
                type="button"
                aria-label={`Bỏ ${f.name}`}
                disabled={disabled}
                onClick={() => {
                  onChange(files.filter((_, j) => j !== i))
                  onError(null)
                }}
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:p-2"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <>
          <input
            ref={input}
            type="file"
            accept={accept.types.join(',')}
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              add(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
          {compact ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => input.current?.click()}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border border-dashed px-2.5 py-1.5 text-xs transition-colors pointer-coarse:py-2.5',
                'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
                dragging ? 'border-primary bg-primary/5 dark:bg-primary/10' : 'hover:border-foreground/30 hover:bg-muted/40',
              )}
            >
              <ImagePlus className={cn('size-4', dragging ? 'text-primary' : 'text-muted-foreground')} />
              <span className="font-medium">{dragging ? `Thả ${accept.noun} vào đây` : `Thêm ${accept.noun}`}</span>
              <span className="text-muted-foreground">
                còn {max - files.length} {accept.noun} · ≤ {MAX_ATTACHMENT_MB}MB
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => input.current?.click()}
              className={cn(
                'flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-4 text-center transition-colors',
                'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
                dragging ? 'border-primary bg-primary/5 dark:bg-primary/10' : 'hover:border-foreground/30 hover:bg-muted/40',
              )}
            >
              <Upload className={cn('size-5', dragging ? 'text-primary' : 'text-muted-foreground')} />
              <span className="text-sm font-medium">
                {dragging ? (
                  `Thả ${accept.noun} vào đây`
                ) : (
                  <>
                    <span className="pointer-fine:hidden">Chạm để chọn {imageOnly ? 'ảnh' : 'ảnh hoặc PDF'}</span>
                    <span className="hidden pointer-fine:inline">Kéo thả, dán ({PASTE_KEY}) hoặc bấm để chọn {accept.noun}</span>
                  </>
                )}
              </span>
              <span className="text-xs text-muted-foreground">
                Còn thêm được {max - files.length} {accept.noun} · {imageOnly ? 'mỗi ảnh' : 'ảnh hoặc PDF'} ≤ {MAX_ATTACHMENT_MB}MB
              </span>
            </button>
          )}
        </>
      )}
    </div>
  )
}
