import { ChevronLeft, ChevronRight, ImageOff, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import { Dialog, DialogPortal, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export interface ViewerImage {
  id: string
  src: string
  name: string
}

/**
 * Xem ảnh toàn màn hình ngay trên trang, không mở thẻ hay link khác. Bấm vào ảnh để phóng to đúng chỗ vừa bấm, bấm lần nữa để
 * thu lại; nhiều ảnh thì chuyển bằng nút hoặc phím mũi tên. Đóng bằng nút X, phím Esc hoặc bấm ra ngoài ảnh. `openId` null = đóng.
 */
export function ImageViewer({ images, openId, onChange }: { images: ViewerImage[]; openId: string | null; onChange: (id: string | null) => void }) {
  const index = images.findIndex((i) => i.id === openId)
  const image = images[index]
  const step = (by: -1 | 1) => {
    const next = images[index + by]
    if (next) onChange(next.id)
  }
  return (
    <Dialog open={!!image} onOpenChange={(open) => !open && onChange(null)}>
      {image && (
        <DialogPortal>
          <DialogPrimitive.Content
            aria-describedby={undefined}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') step(-1)
              if (e.key === 'ArrowRight') step(1)
            }}
            className="fixed inset-0 z-50 bg-black/90 text-white outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
          >
            <DialogTitle className="sr-only">Ảnh {image.name}</DialogTitle>
            <Picture key={image.id} image={image} onClose={() => onChange(null)} />
            {images.length > 1 && (
              <>
                <span className="absolute top-[max(1.25rem,env(safe-area-inset-top))] left-4 rounded-full bg-black/60 px-3 py-1 text-sm tabular-nums">
                  {index + 1}/{images.length}
                </span>
                <ViewerButton label="Ảnh trước" icon={ChevronLeft} disabled={index === 0} onClick={() => step(-1)} className="top-1/2 left-3 -translate-y-1/2" />
                <ViewerButton label="Ảnh sau" icon={ChevronRight} disabled={index === images.length - 1} onClick={() => step(1)} className="top-1/2 right-3 -translate-y-1/2" />
              </>
            )}
            <ViewerButton label="Đóng" icon={X} onClick={() => onChange(null)} className="top-[max(0.75rem,env(safe-area-inset-top))] right-3" />
          </DialogPrimitive.Content>
        </DialogPortal>
      )}
    </Dialog>
  )
}

/** Phóng to: bề rộng ảnh (px) và điểm vừa bấm, tính theo phần của ảnh (0–1), để cuộn tới đó. */
interface Zoom {
  width: number
  x: number
  y: number
}

/** Ảnh vừa khung; phóng to thì theo cỡ gốc (ít nhất gấp 2, nhiều nhất gấp 4 lần cỡ vừa khung) và cuộn để xem từng phần. */
function Picture({ image, onClose }: { image: ViewerImage; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const [zoom, setZoom] = useState<Zoom | null>(null)
  const [failed, setFailed] = useState(false)

  useLayoutEffect(() => {
    const el = box.current
    if (zoom && el) el.scrollTo(zoom.x * el.scrollWidth - el.clientWidth / 2, zoom.y * el.scrollHeight - el.clientHeight / 2)
  }, [zoom])

  function toggle(x = 0.5, y = 0.5) {
    const el = img.current
    if (!el) return
    const fit = el.clientWidth
    setZoom(zoom ? null : { width: Math.min(Math.max(el.naturalWidth, fit * 2), fit * 4), x, y })
  }

  return (
    <>
      <div ref={box} onClick={(e) => e.target === e.currentTarget && onClose()} className="absolute inset-0 flex overflow-auto overscroll-contain">
        {failed ? (
          <p className="m-auto flex items-center gap-2 text-sm">
            <ImageOff className="size-5" />
            Không tải được ảnh
          </p>
        ) : (
          <img
            ref={img}
            src={image.src}
            alt={image.name}
            onError={() => setFailed(true)}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              toggle((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
            }}
            style={zoom ? { width: zoom.width } : undefined}
            className={cn('m-auto', zoom ? 'max-w-none shrink-0 cursor-zoom-out' : 'max-h-full max-w-full cursor-zoom-in object-contain')}
          />
        )}
      </div>
      {!failed && (
        <ViewerButton
          label={zoom ? 'Thu nhỏ' : 'Phóng to'}
          icon={zoom ? ZoomOut : ZoomIn}
          onClick={() => toggle()}
          className="top-[max(0.75rem,env(safe-area-inset-top))] right-16"
        />
      )}
    </>
  )
}

function ViewerButton({
  label,
  icon: Icon,
  disabled,
  onClick,
  className,
}: {
  label: string
  icon: ComponentType<{ className?: string }>
  disabled?: boolean
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'absolute flex size-11 items-center justify-center rounded-full bg-black/60 outline-none hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-30',
        className,
      )}
    >
      <Icon className="size-6" />
    </button>
  )
}
