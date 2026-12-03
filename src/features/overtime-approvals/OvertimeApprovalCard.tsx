import { Check, CircleCheck, CircleX, ImageOff, Loader2, ShieldCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { formatDateTime, formatDuration, formatTime, formatWorkDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { OvertimeApproval, OvertimeApprovalPunch, OvertimeApprovalStatus } from './overtime-approvals.types'
import { overtimePhotoUrl, useReviewOvertime } from './use-overtime-approvals'

export const STATUS_LABEL: Record<OvertimeApprovalStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
}

const STATUS_STYLE: Record<OvertimeApprovalStatus, string> = {
  pending: 'border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300',
  approved:
    'border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300',
  rejected: 'border-rose-200 bg-rose-100 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300',
}

const SLOT_LABEL = { overtime_in: 'Vào tăng ca', overtime_out: 'Ra tăng ca' } as const

export function OvertimeStatusBadge({ status }: { status: OvertimeApprovalStatus }) {
  return (
    <Badge variant="outline" className={cn('font-normal', STATUS_STYLE[status])}>
      {STATUS_LABEL[status]}
    </Badge>
  )
}

const hoursLabel = (h: number) => `${h.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} giờ`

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
  return <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full -scale-x-100 object-cover" />
}

/** Một ngày tăng ca chờ duyệt / đã xử lý: ảnh vào và ra tăng ca cạnh nhau, giờ sẽ tính, cam kết của nhân sự, nút duyệt. */
export function OvertimeApprovalCard({ item, selected = false }: { item: OvertimeApproval; selected?: boolean }) {
  const review = useReviewOvertime()
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const [zoom, setZoom] = useState<OvertimeApprovalPunch | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const name = item.user.fullName?.trim() || item.user.email
  const busy = review.isPending

  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [selected])

  const act = (action: 'approve' | 'reject') =>
    review.mutate(
      { id: item.id, action, note: action === 'reject' ? note : undefined },
      {
        onSuccess: () => {
          setRejecting(false)
          setNote('')
        },
      },
    )

  return (
    <Card ref={ref} className={cn('gap-0 p-0', selected && 'ring-2 ring-primary')}>
      <div className="flex flex-col gap-3 p-3 md:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-medium">{name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {[item.user.department, item.user.email].filter(Boolean).join(' · ')}
            </p>
          </div>
          <OvertimeStatusBadge status={item.status} />
        </div>

        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
          <span className="font-medium capitalize">{formatWorkDate(item.workDate, { long: true })}</span>
          <span className="tabular-nums">
            {formatTime(item.overtime.inAt)} – {formatTime(item.overtime.outAt)}
            <span className="text-muted-foreground"> · {formatDuration(item.overtime.workedMinutes)}</span>
          </span>
          <span className="text-muted-foreground">
            Tính <span className="font-medium text-foreground tabular-nums">{hoursLabel(item.overtime.hours)}</span> tăng ca (×1,25)
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(['overtime_in', 'overtime_out'] as const).map((slot) => {
            const p = item.punches.find((x) => x.slot === slot)
            return (
              <figure key={slot} className="min-w-0 space-y-1">
                {p ? (
                  <button
                    type="button"
                    onClick={() => setZoom(p)}
                    aria-label={`Xem ảnh ${SLOT_LABEL[slot].toLowerCase()} lúc ${formatTime(p.at)}`}
                    className="relative block aspect-4/3 w-full overflow-hidden rounded-lg bg-muted ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Photo src={overtimePhotoUrl(item.id, slot)} />
                    <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-linear-to-t from-black/75 via-black/40 to-transparent px-2 pt-5 pb-1.5 text-left text-white">
                      <span className="truncate text-xs font-medium">{SLOT_LABEL[slot]}</span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{formatTime(p.at)}</span>
                    </span>
                  </button>
                ) : (
                  <div className="flex aspect-4/3 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">
                    Không có ảnh
                  </div>
                )}
                {p?.note && <figcaption className="text-xs text-muted-foreground">Ghi chú: {p.note}</figcaption>}
              </figure>
            )
          })}
        </div>

        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="mt-px size-3.5 shrink-0 text-emerald-600" />
          <span>
            Nhân sự đã xác nhận giờ tăng ca chính xác và cam kết chịu trách nhiệm nếu sai sót · {formatDateTime(item.committedAt)}
          </span>
        </p>
        {item.routedTo === 'manager' && item.routeNote && (
          <p className="text-xs text-muted-foreground">Gửi chung Quản lý / HR: {item.routeNote}</p>
        )}
        {item.approver && item.routedTo !== 'manager' && (
          <p className="text-xs text-muted-foreground">Gửi duyệt: {item.approver.name}</p>
        )}

        {item.status !== 'pending' && (
          <div
            className={cn(
              'flex items-start gap-2 rounded-lg border p-2.5 text-sm',
              item.status === 'approved' ? 'border-emerald-500/25 bg-emerald-500/5' : 'border-rose-500/25 bg-rose-500/5',
            )}
          >
            {item.status === 'approved' ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            ) : (
              <CircleX className="mt-0.5 size-4 shrink-0 text-rose-600" />
            )}
            <div className="min-w-0">
              <p>
                {item.status === 'approved' ? 'Đã duyệt, giờ tăng ca đã được tính' : 'Đã từ chối, không tính tăng ca'}
                {item.reviewedBy && <span className="text-muted-foreground"> · {item.reviewedBy.name}</span>}
                {item.reviewedAt && <span className="text-muted-foreground"> · {formatDateTime(item.reviewedAt)}</span>}
              </p>
              {item.reviewNote && <p className="text-xs text-muted-foreground">Lý do: {item.reviewNote}</p>}
            </div>
          </div>
        )}

        {item.canReview && rejecting && (
          <div className="space-y-2">
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Lý do từ chối (bắt buộc), vd ảnh không rõ mặt, không có yêu cầu tăng ca…"
              maxLength={1000}
              rows={2}
              autoFocus
              className="text-base md:pointer-fine:text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" className="pointer-coarse:h-11" disabled={busy} onClick={() => setRejecting(false)}>
                Huỷ
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="pointer-coarse:h-11"
                disabled={busy || !note.trim()}
                onClick={() => act('reject')}
              >
                {busy && <Loader2 className="animate-spin" />}
                Xác nhận từ chối
              </Button>
            </div>
          </div>
        )}

        {item.canReview && !rejecting && (
          <div className="flex flex-wrap justify-end gap-2">
            {item.status !== 'rejected' && (
              <Button type="button" variant="outline" size="sm" className="pointer-coarse:h-11" disabled={busy} onClick={() => setRejecting(true)}>
                <X data-icon="inline-start" />
                {item.status === 'approved' ? 'Đổi thành từ chối' : 'Từ chối'}
              </Button>
            )}
            {item.status !== 'approved' && (
              <Button type="button" size="sm" className="pointer-coarse:h-11" disabled={busy} onClick={() => act('approve')}>
                {busy ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <Check data-icon="inline-start" />}
                {item.status === 'rejected' ? 'Đổi thành duyệt' : 'Duyệt tăng ca'}
              </Button>
            )}
          </div>
        )}
      </div>

      <Dialog open={zoom !== null} onOpenChange={(open) => !open && setZoom(null)}>
        <DialogContent className="sm:max-w-2xl">
          {zoom && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {SLOT_LABEL[zoom.slot]} lúc <span className="tabular-nums">{formatTime(zoom.at)}</span>
                </DialogTitle>
                <DialogDescription>
                  {name} · <span className="capitalize">{formatWorkDate(item.workDate, { long: true })}</span>
                </DialogDescription>
              </DialogHeader>
              <div className="relative aspect-4/3 overflow-hidden rounded-xl border bg-muted">
                <Photo key={zoom.slot} src={overtimePhotoUrl(item.id, zoom.slot)} iconClassName="size-8" />
              </div>
              {zoom.note && <p className="text-sm text-muted-foreground">Ghi chú: {zoom.note}</p>}
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
