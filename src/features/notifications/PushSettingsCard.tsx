import { Bell, Loader2, Send, Share } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { usePushStatus } from './use-push'

function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-relaxed text-muted-foreground">{children}</p>
}

/**
 * Trạng thái thông báo trên thiết bị đang dùng. Thông báo luôn bật (không có nút bật / tắt, xem `AutoPush`):
 * thẻ này chỉ nói thiết bị đã nhận được chưa, cách cho phép lại khi bị chặn, và gửi thử.
 */
export function PushSettingsCard() {
  const push = usePushStatus()

  let body: ReactNode
  if (push.serverEnabled === false) {
    body = <Note>Máy chủ chưa bật thông báo đẩy (thiếu khoá VAPID). Báo quản trị viên cấu hình.</Note>
  } else if (push.support === 'ios-install') {
    body = (
      <Note>
        <Share className="mr-1 inline size-4 -translate-y-px text-primary" />
        iPhone chỉ nhận thông báo khi mở app từ màn hình chính: trong Safari bấm <b>Chia sẻ</b> →{' '}
        <b>Thêm vào Màn hình chính</b>, rồi mở app từ biểu tượng vừa thêm và chọn <b>Cho phép</b> khi được hỏi
        (cần iOS 16.4 trở lên).
      </Note>
    )
  } else if (push.support === 'insecure') {
    body = <Note>Cần mở trang qua HTTPS thì trình duyệt mới cho nhận thông báo.</Note>
  } else if (push.support === 'unsupported') {
    body = <Note>Trình duyệt này không hỗ trợ thông báo đẩy. Dùng Chrome, Edge, Firefox hoặc Safari bản mới.</Note>
  } else if (push.permission === 'denied') {
    body = (
      <Note>
        Thông báo của trang này đang bị chặn. Mở cài đặt trang (biểu tượng ổ khoá cạnh địa chỉ) hoặc cài đặt thông báo của
        điện thoại, cho phép thông báo, rồi mở lại app.
      </Note>
    )
  } else if (push.subscribed === null) {
    body = (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Đang kiểm tra…
      </p>
    )
  } else if (push.subscribed) {
    body = (
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-emerald-700 dark:text-emerald-400">Thiết bị này đang nhận thông báo.</p>
        <Button variant="outline" size="sm" className="pointer-coarse:h-10" onClick={() => push.test.mutate()} disabled={push.test.isPending}>
          {push.test.isPending ? <Loader2 className="animate-spin" /> : <Send />}
          Gửi thử
        </Button>
      </div>
    )
  } else {
    body = (
      <div className="space-y-2">
        <Note>Bấm nút bên dưới. Trình duyệt hỏi quyền thì chọn Cho phép.</Note>
        <Button size="sm" className="pointer-coarse:h-10" onClick={() => push.enable.mutate()} disabled={push.enable.isPending}>
          {push.enable.isPending ? <Loader2 className="animate-spin" /> : <Bell />}
          Cho phép thông báo
        </Button>
      </div>
    )
  }

  return (
    <Card>
      <CardContent className="space-y-2">
        <div className="flex items-center gap-2">
          <Bell className="size-4 text-primary" />
          <h3 className="text-sm font-semibold">Thông báo trên thiết bị này</h3>
          {push.devices > 0 && (
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">Tài khoản đang nhận trên {push.devices} thiết bị</span>
          )}
        </div>
        {body}
      </CardContent>
    </Card>
  )
}
