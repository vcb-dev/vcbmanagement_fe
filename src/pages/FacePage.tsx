import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { FacePhotos } from '@/features/face/FacePhotos'
import { FaceScan } from '@/features/face/FaceScan'
import { FACE_STATUS_LABEL, REENROLL_STATUS_LABEL } from '@/features/face/face.types'
import { useFaceMe, useRequestFaceReenroll } from '@/features/face/use-face'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

export function FacePage() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-4 overflow-x-clip p-3 pb-8 sm:space-y-6 sm:p-4 md:p-6 lg:p-8">
      <PageHeader
        hideTitleOnPhone
        title="Đăng ký khuôn mặt"
        description="Lần đầu chụp xong là được duyệt. Đăng ký lại thì chụp lại, nhập lý do, rồi chờ HR."
      />
      <MyFace />
    </div>
  )
}

function MyFace() {
  const { data, isPending } = useFaceMe()
  const queryClient = useQueryClient()
  const request = useRequestFaceReenroll()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const profile = data?.profile
  const current = data?.reenroll?.current ?? null
  const history = data?.reenroll?.history ?? []
  const userId = data?.userId
  const canScan = !current
  const tone =
    profile?.status === 'approved'
      ? 'border-emerald-500/25 bg-emerald-500/5'
      : profile?.status === 'rejected'
        ? 'border-destructive/25 bg-destructive/5'
        : 'border bg-muted/30'

  return (
    <Card>
      <CardHeader>
        <CardTitle>Đăng ký khuôn mặt</CardTitle>
        <CardDescription>
          Mở camera và làm theo hướng dẫn (nhìn thẳng, quay trái, quay phải) — giống Face ID, không tải ảnh lên.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isPending ? (
          <p className="text-sm text-muted-foreground">Đang tải…</p>
        ) : (
          <div className={cn('rounded-xl border p-3 text-sm', tone)}>
            {!profile ? (
              <p>Bạn chưa đăng ký khuôn mặt. Đăng ký lần đầu thì được duyệt ngay.</p>
            ) : (
              <div className="space-y-1">
                <p className="font-medium">
                  Trạng thái: {FACE_STATUS_LABEL[profile.status]} · {profile.photoCount} ảnh
                </p>
                {profile.status === 'approved' && !current && (
                  <p className="text-xs text-muted-foreground">Đã lưu. Có thể chấm công trên điện thoại.</p>
                )}
                {current?.status === 'pending' && (
                  <p className="text-xs text-muted-foreground">Đăng ký lại đang chờ HR duyệt. Khuôn mặt hiện tại vẫn dùng để chấm công.</p>
                )}
                {profile.status === 'rejected' && (
                  <p className="text-xs text-destructive">{profile.rejectReason ?? 'Đăng ký bị từ chối, hãy chụp lại.'}</p>
                )}
              </div>
            )}
          </div>
        )}
        {userId && profile && profile.photoCount > 0 && (
          <FacePhotos
            userId={userId}
            count={profile.photoCount}
            labels={profile.photoLabels ?? []}
            submittedAt={profile.submittedAt}
          />
        )}

        {canScan && (
          <FaceScan
            kind="enroll"
            idleLabel={profile ? 'Đăng ký lại khuôn mặt' : 'Mở camera để đăng ký'}
            onDone={(result) => {
              if (result.needsReason && result.sessionId) {
                setSessionId(result.sessionId)
                setReason('')
                setOpen(true)
                return
              }
              toast.success('Đã đăng ký khuôn mặt. Bạn có thể chấm công.')
              void queryClient.invalidateQueries({ queryKey: ['face'] })
              void queryClient.invalidateQueries({ queryKey: ['attendance', 'today'] })
            }}
          />
        )}

        {history.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Lịch sử đăng ký lại</p>
            <ul className="space-y-2">
              {history.map((row) => (
                <li key={row.id} className="rounded-xl border px-3 py-2 text-sm">
                  <p className="font-medium">{REENROLL_STATUS_LABEL[row.status]}</p>
                  <p className="text-muted-foreground">{row.reason}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(row.createdAt)}</p>
                  {row.reviewNote && <p className="text-xs text-destructive">{row.reviewNote}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lý do đăng ký lại</DialogTitle>
            <DialogDescription>Đã chụp nhìn thẳng, quay trái và quay phải. Nhập lý do thay đổi để gửi HR duyệt.</DialogDescription>
          </DialogHeader>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ví dụ: đổi kiểu tóc, ảnh cũ không nhận ra"
            maxLength={500}
          />
          <DialogFooter>
            <Button
              disabled={request.isPending || !sessionId || reason.trim().length < 5}
              onClick={() => {
                if (!sessionId) return
                request.mutate(
                  { sessionId, reason: reason.trim() },
                  {
                    onSuccess: () => {
                      setOpen(false)
                      setReason('')
                      setSessionId(null)
                    },
                  },
                )
              }}
            >
              Gửi HR duyệt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
