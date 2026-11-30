import { Check, ShieldX, X } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { REENROLL_STATUS_LABEL, type FaceReenrollAdminRow, type FaceReenrollStatus } from '@/features/face/face.types'
import { useFaceReenrollAdmin, useReviewFaceReenroll } from '@/features/face/use-face'
import { getApiErrorMessage } from '@/lib/api-client'
import { formatDateTime } from '@/lib/format'
import { displayName } from '@/lib/user-display'

const FILTERS = [undefined, 'pending', 'approved', 'rejected', 'completed'] as const

export function FaceReviewPage() {
  const [status, setStatus] = useState<FaceReenrollStatus | undefined>('pending')
  const { data, isPending, isError, error, refetch } = useFaceReenrollAdmin(status)
  const review = useReviewFaceReenroll()
  const [rejecting, setRejecting] = useState<FaceReenrollAdminRow | null>(null)
  const [reason, setReason] = useState('')

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-6 lg:p-8">
      <PageHeader
        title="Duyệt đăng ký lại khuôn mặt"
        description="Lần đầu nhân viên đăng ký thì được duyệt ngay. Chỉ đơn xin đăng ký lại mới cần HR duyệt."
      />
      <Card>
        <CardHeader>
          <CardTitle>Yêu cầu đăng ký lại</CardTitle>
          <CardDescription>Nhân viên đã chụp nhìn thẳng, trái và phải, kèm lý do. Duyệt thì khuôn mặt mới được dùng để chấm công.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((s) => (
              <Button key={s ?? 'all'} size="sm" variant={status === s ? 'default' : 'outline'} onClick={() => setStatus(s)}>
                {s ? REENROLL_STATUS_LABEL[s] : 'Tất cả'}
              </Button>
            ))}
          </div>
          {isPending && !data ? (
            <p className="text-sm text-muted-foreground">Đang tải…</p>
          ) : isError ? (
            <p className="py-8 text-center text-sm text-destructive">
              {getApiErrorMessage(error)}{' '}
              <button type="button" className="underline" onClick={() => void refetch()}>
                Thử lại
              </button>
            </p>
          ) : !data?.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Không có yêu cầu nào.</p>
          ) : (
            <div className="space-y-4">
              {data.map((row) => (
                <div key={row.id} className="space-y-3 rounded-xl border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{displayName(row.user)}</p>
                      <p className="text-xs text-muted-foreground">{row.user.email}</p>
                      <p className="mt-2 text-sm">{row.reason}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(row.createdAt)}</p>
                    </div>
                    <Badge variant={row.status === 'rejected' ? 'destructive' : row.status === 'pending' ? 'outline' : 'default'}>
                      {REENROLL_STATUS_LABEL[row.status]}
                    </Badge>
                  </div>
                  {row.photoUrls.length > 0 && (
                    <div className="grid grid-cols-3 gap-2">
                      {row.photoUrls.map((url, i) => (
                        <figure key={url} className="space-y-1">
                          <img src={url} alt={row.photoLabels[i] ?? 'Ảnh đăng ký lại'} className="aspect-[3/4] w-full -scale-x-100 rounded-xl object-cover" />
                          <figcaption className="text-center text-xs text-muted-foreground">{row.photoLabels[i]}</figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                  {row.reviewNote && <p className="text-xs text-destructive">{row.reviewNote}</p>}
                  {row.status === 'pending' && (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => review.approve.mutate(row.id)} disabled={review.approve.isPending}>
                        <Check />
                        Duyệt
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setRejecting(row)}>
                        <X />
                        Từ chối
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!rejecting} onOpenChange={(next) => !next && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Từ chối đăng ký lại</DialogTitle>
            <DialogDescription>{rejecting ? displayName(rejecting.user) : ''} giữ khuôn mặt đang dùng.</DialogDescription>
          </DialogHeader>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do từ chối" maxLength={255} />
          <DialogFooter>
            <Button
              variant="destructive"
              onClick={() => {
                if (!rejecting) return
                review.reject.mutate({ id: rejecting.id, reason: reason.trim() || undefined })
                setRejecting(null)
                setReason('')
              }}
            >
              <ShieldX />
              Từ chối
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
