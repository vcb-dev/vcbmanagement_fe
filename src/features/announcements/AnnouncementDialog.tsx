import { ArrowDown, Check, Loader2, Timer } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AnnouncementAttachments } from './AnnouncementAttachments'
import { AnnouncementText } from './AnnouncementText'
import { useAcknowledgeAnnouncement, useMyAnnouncements } from './use-announcements'

/** Còn cách cuối chừng này px thì coi như đã kéo hết: lúc đó chữ đã hiện hết và nút Đã nhận ở cuối đã nằm trong màn hình. */
const END_TOLERANCE = 24
/** Số giây tối thiểu từ lúc mở thông báo tới khi bấm được Đã nhận, để không ai lướt qua rồi bấm luôn. */
const READ_SECONDS = 5

/**
 * Xem toàn bộ một thông báo và bấm Đã nhận. Nút Đã nhận nằm cuối nội dung, kéo xuống hết mới gặp, và chỉ bấm được khi đã mở đủ `READ_SECONDS` giây và đã kéo xuống hết nội
 * dung (nội dung ngắn hiện đủ thì chỉ cần đợi). Nhận xong mà còn thông báo khác chưa nhận thì mở luôn cái tiếp theo, hết thì đóng.
 * `id` null = đóng.
 */
export function AnnouncementDialog({ id, onChange }: { id: string | null; onChange: (id: string | null) => void }) {
  const { data } = useMyAnnouncements()
  const ack = useAcknowledgeAnnouncement()
  const item = data?.find((a) => a.id === id)
  const waiting = data?.filter((a) => !a.acknowledgedAt) ?? []
  const next = waiting.find((a) => a.id !== id)
  // Theo từng bản nội dung: sang thông báo khác, hoặc admin vừa sửa trong lúc đang xem, thì phải đọc lại từ đầu.
  const version = item ? `${item.id}:${item.editedAt ?? ''}` : null
  const [readVersion, setReadVersion] = useState<string | null>(null)
  const [fittingVersion, setFittingVersion] = useState<string | null>(null)
  const readAll = readVersion === version || fittingVersion === version
  const onMeasure = (view: ReadView) => {
    if (view === 'end') setReadVersion(version)
    setFittingVersion(view === 'fits' ? version : null)
  }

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
          <ReadArea key={version} hint={!item.acknowledgedAt && !readAll} onMeasure={onMeasure}>
            <AnnouncementText text={item.content} />
            <AnnouncementAttachments announcementId={item.id} items={item.attachments} />
            <div className="mt-5 flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground max-sm:text-center">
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
                <AckButton
                  key={version}
                  ready={readAll}
                  pending={ack.isPending}
                  onClick={() => ack.mutate(item, { onSuccess: () => onChange(next?.id ?? null) })}
                />
              )}
            </div>
          </ReadArea>
        </DialogContent>
      )}
    </Dialog>
  )
}

/** Nút Đã nhận có đếm ngược. Bên gọi đặt `key` theo nội dung: sang thông báo khác hoặc nội dung vừa sửa thì đếm lại. */
function AckButton({ ready, pending, onClick }: { ready: boolean; pending: boolean; onClick: () => void }) {
  const [left, setLeft] = useState(READ_SECONDS)
  const waiting = left > 0
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(timer)
  }, [waiting])
  return (
    <Button className="w-full tabular-nums pointer-coarse:h-11 sm:w-auto" disabled={!ready || waiting || pending} onClick={onClick}>
      {pending ? <Loader2 className="animate-spin" /> : waiting ? <Timer /> : <Check />}
      {waiting ? `Đã nhận (đợi ${left} giây)` : 'Đã nhận'}
    </Button>
  )
}

/** `fits`: hiện đủ, không có gì để kéo. `end`: đã kéo tới cuối. `more`: còn nội dung bên dưới. */
type ReadView = 'fits' | 'end' | 'more'

/**
 * Vùng cuộn nội dung, báo `onMeasure` khi mở, khi kéo và khi đổi cỡ. Bên gọi đặt `key` theo nội dung để nội dung mới bắt đầu từ
 * đầu. `hint`: hiện dòng nhắc kéo xuống ở mép dưới. `fits` chỉ đúng lúc đo (CSS chưa áp xong thì khung cao bằng nội dung), nên bên gọi không được nhớ như `end`.
 */
function ReadArea({
  hint,
  onMeasure,
  children,
}: {
  hint: boolean
  onMeasure: (view: ReadView) => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const measure = () => {
    const el = ref.current
    if (!el || !el.clientHeight) return
    const hidden = el.scrollHeight - el.clientHeight
    onMeasure(hidden <= END_TOLERANCE ? 'fits' : hidden - el.scrollTop <= END_TOLERANCE ? 'end' : 'more')
  }
  const latestMeasure = useRef(measure)
  useLayoutEffect(() => {
    latestMeasure.current = measure
  })

  // Theo dõi cả khung (xoay ngang điện thoại) lẫn nội dung (chữ dài ra khi tải xong phông).
  useLayoutEffect(() => {
    latestMeasure.current()
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => latestMeasure.current())
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {/* tabIndex: dùng bàn phím vẫn cuộn được (Safari không tự cho vùng cuộn nhận phím). Không vẽ viền focus vì hộp thoại tự
          focus vào đây mỗi lần mở. */}
      <div
        ref={ref}
        tabIndex={0}
        role="region"
        aria-label="Nội dung thông báo"
        onScroll={measure}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 outline-none"
      >
        <div>{children}</div>
      </div>
      {/* Phủ lên chữ chứ không chiếm chỗ, để lúc ẩn đi nội dung không bị xô. */}
      <p
        aria-hidden={!hint}
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-linear-to-t from-popover from-50% to-transparent pt-10 pb-3 text-xs font-medium text-amber-700 transition-opacity dark:text-amber-400',
          !hint && 'opacity-0',
        )}
      >
        <ArrowDown className="size-4 shrink-0" />
        Kéo xuống đọc hết để bấm Đã nhận
      </p>
    </div>
  )
}
