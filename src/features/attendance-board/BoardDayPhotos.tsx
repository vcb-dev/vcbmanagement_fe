import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SLOT_LABEL, type AttendancePunch, type AttendanceRecord } from '@/features/attendance/attendance.types'
import { formatMeters } from '@/features/attendance/use-geolocation'
import { API_BASE_URL } from '@/lib/api-client'
import { formatTime, formatWorkDate } from '@/lib/format'
import { cn } from '@/lib/utils'

function photoUrl(record: AttendanceRecord, punch: AttendancePunch) {
  return `${API_BASE_URL}/attendance/${record.id}/photos/${punch.slot}`
}

function Photo({ src, iconClassName }: { src: string; iconClassName?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
        <ImageOff className={cn('size-5', iconClassName)} />
        Không tải được ảnh
      </div>
    )
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-full -scale-x-100 object-cover"
    />
  )
}

/** Các dòng thông tin kiểm tra của một lượt chấm (giờ máy, khuôn mặt, nền, GPS, ghi chú). */
function punchDetails(p: AttendancePunch): string[] {
  const lines: string[] = []
  if (p.screenTime) lines.push(`Giờ máy ${p.screenTime}${p.screenDate ? ` · ${p.screenDate}` : ''}`)
  if (p.faceScore != null) lines.push(`Khuôn mặt khớp ${Math.round(p.faceScore * 100)}%`)
  if (p.sceneScore != null) {
    const where =
      p.floorNote === 'tầng 4' || p.floorNote === 'tầng 7'
        ? `Đồng hồ tường ${p.floorNote}`
        : `Nền văn phòng${p.floorNote ? ` ${p.floorNote}` : ''}`
    lines.push(`${where} ${Math.round(p.sceneScore * 100)}%`)
  }
  if (p.distanceMeters !== null) lines.push(`Cách công ty ${formatMeters(p.distanceMeters)}`)
  return lines
}

/** Ảnh chấm công của ngày, hiện lớn ở đầu khung chi tiết; bấm một ảnh để xem cỡ lớn và chuyển qua lại. */
export function BoardDayPhotos({ record, title }: { record: AttendanceRecord; title: string }) {
  const [active, setActive] = useState<number | null>(null)
  const punches = record.punches
  const current = active === null ? null : punches[active]

  function step(delta: number) {
    setActive((i) => (i === null ? i : Math.min(punches.length - 1, Math.max(0, i + delta))))
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowLeft') step(-1)
    if (e.key === 'ArrowRight') step(1)
  }

  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">Ảnh chấm công</h3>
        <span className="text-xs text-muted-foreground">Bấm ảnh để xem lớn</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {punches.map((p, i) => (
          <button
            key={p.slot}
            type="button"
            onClick={() => setActive(i)}
            aria-label={`Xem ảnh ${SLOT_LABEL[p.slot].toLowerCase()} lúc ${formatTime(p.at)}`}
            className={cn(
              'group relative aspect-4/3 overflow-hidden rounded-lg bg-muted ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring',
              punches.length === 1 && 'col-span-2',
            )}
          >
            <Photo src={photoUrl(record, p)} />
            <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-linear-to-t from-black/75 via-black/40 to-transparent px-2 pt-5 pb-1.5 text-left text-white">
              <span className="truncate text-xs font-medium">{SLOT_LABEL[p.slot]}</span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{formatTime(p.at)}</span>
            </span>
            {p.note && (
              <span className="absolute top-1.5 right-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] leading-none font-medium text-white">
                Có ghi chú
              </span>
            )}
          </button>
        ))}
      </div>

      <Dialog open={current !== null} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="sm:max-w-2xl" onKeyDown={onKeyDown}>
          {current && active !== null && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {SLOT_LABEL[current.slot]} lúc <span className="tabular-nums">{formatTime(current.at)}</span>
                </DialogTitle>
                <DialogDescription>
                  {title} · <span className="capitalize">{formatWorkDate(record.workDate, { long: true })}</span>
                </DialogDescription>
              </DialogHeader>
              <div className="relative aspect-4/3 overflow-hidden rounded-xl border bg-muted">
                <Photo key={current.slot} src={photoUrl(record, current)} iconClassName="size-8" />
              </div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5 text-sm text-muted-foreground">
                  {punchDetails(current).map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                  {current.note && <p className="break-words text-foreground">“{current.note}”</p>}
                </div>
                {punches.length > 1 && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={active === 0}
                      onClick={() => step(-1)}
                      aria-label="Ảnh trước"
                    >
                      <ChevronLeft />
                    </Button>
                    <span className="min-w-8 text-center text-xs text-muted-foreground tabular-nums">
                      {active + 1}/{punches.length}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={active === punches.length - 1}
                      onClick={() => step(1)}
                      aria-label="Ảnh sau"
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
