import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react'
import { ArrowDown, ArrowUp, Film, GripVertical, ImageOff, Loader2, RotateCw, X } from 'lucide-react'
import { use, useEffect, useRef, useState, type ComponentType } from 'react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { attachmentUrl } from './attachments'
import { MediaContext, nextSlot, removeMedia } from './editor-media'
import { GRIP, startPointerDrag } from './pointer-drag'
import type { UploadItem } from './use-attachment-uploads'

/** Khối ảnh / video trong ô soạn: kéo để đổi chỗ, hoặc bấm nút lên / xuống (dùng được bằng bàn phím và trên điện thoại). */
export function MediaView({ node, editor, getPos, selected }: ReactNodeViewProps) {
  const { announcementId, uploads, moveTo, over, drop, leave } = use(MediaContext)!
  const [dragging, setDragging] = useState(false)
  const item = uploads.items.find((i) => i.key === node.attrs.key)
  const name = item?.name ?? 'File không còn'
  const pos = getPos() ?? 0
  const uploading = item && !item.attachment && !item.error

  return (
    <NodeViewWrapper className="py-1.5 select-none" onDragStart={(e: React.DragEvent) => e.preventDefault()}>
      <div
        className={cn(
          'w-fit max-w-full min-w-64 cursor-grab overflow-hidden rounded-lg border bg-muted/40 transition-opacity',
          selected && 'border-ring ring-2 ring-ring/50',
          dragging && 'opacity-40',
        )}
        // Phần kéo đã nhận cú nhấn chuột nên trình soạn không tự chọn khối; chọn ở đây để xoá được bằng Backspace.
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest('button')) editor.chain().setNodeSelection(getPos() ?? pos).focus(null, { scrollIntoView: false }).run()
        }}
        onPointerDown={(e) =>
          startPointerDrag(e, name, {
            onMove: (x, y) => {
              setDragging(true)
              over(x, y)
            },
            onEnd: (dropped) => {
              setDragging(false)
              if (dropped) drop(getPos() ?? pos)
              else leave()
            },
          })
        }
      >
        {item ? (
          <Preview item={item} src={announcementId && attachmentUrl(announcementId, item.key)} />
        ) : (
          <ImageOff className="m-4 size-6 text-muted-foreground" />
        )}
        <div className="flex items-center gap-1 border-t bg-background/60 pl-1 text-xs">
          <span {...GRIP} aria-hidden className="flex h-8 w-6 shrink-0 touch-none items-center justify-center text-muted-foreground pointer-coarse:size-11">
            <GripVertical className="size-4" />
          </span>
          <span className={cn('min-w-0 flex-1 truncate', item?.error && 'text-destructive')} title={item?.error ?? name}>
            {item?.error ?? name}
          </span>
          {uploading &&
            (item.progress < 1 ? (
              <>
                <Progress value={item.progress * 100} aria-label={`Đang tải ${name}`} className="w-16" />
                <span className="tabular-nums">{Math.round(item.progress * 100)}%</span>
              </>
            ) : (
              <Loader2 className="size-3.5 animate-spin" aria-label="Đang lưu" />
            ))}
          {item?.error && item.file && <Action label={`Tải lại ${name}`} icon={RotateCw} onClick={() => uploads.retry(item)} />}
          <Action
            label={`Chuyển ${name} lên trên`}
            icon={ArrowUp}
            disabled={nextSlot(editor.state.doc, pos, -1) === null}
            onClick={() => moveTo(pos, nextSlot(editor.state.doc, pos, -1))}
          />
          <Action
            label={`Chuyển ${name} xuống dưới`}
            icon={ArrowDown}
            disabled={nextSlot(editor.state.doc, pos, 1) === null}
            onClick={() => moveTo(pos, nextSlot(editor.state.doc, pos, 1))}
          />
          <Action label={`Bỏ ${name}`} icon={X} onClick={() => editor.view.dispatch(removeMedia(editor.state.tr, pos))} />
        </div>
      </div>
    </NodeViewWrapper>
  )
}

function Action({ label, icon: Icon, disabled, onClick }: { label: string; icon: ComponentType; disabled?: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      disabled={disabled}
      className="size-8 shrink-0 text-muted-foreground pointer-coarse:size-11"
      onClick={onClick}
    >
      <Icon />
    </Button>
  )
}

/** File vừa chọn thì xem ngay từ máy, thu hồi bộ nhớ khi bỏ ra; file đã gửi thì lấy từ máy chủ. */
function Preview({ item, src }: { item: UploadItem; src?: string }) {
  const media = useRef<HTMLImageElement & HTMLVideoElement>(null)
  const { file, kind } = item
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    if (media.current) media.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  const common = { ref: media, src: file ? undefined : src, className: 'mx-auto block max-h-56 max-w-full' }
  if (kind === 'image') return <img {...common} alt="" draggable={false} />
  return (
    <div className="relative min-h-24 bg-black">
      <video {...common} muted playsInline preload="metadata" />
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="rounded-full bg-black/60 p-2.5 text-white">
          <Film className="size-5" />
        </span>
      </span>
    </div>
  )
}
