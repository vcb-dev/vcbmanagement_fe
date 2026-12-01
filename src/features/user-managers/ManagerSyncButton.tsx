import { Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/format'
import { useManagerSync, useStartManagerSync } from './use-user-managers'

/** Đọc lại người quản lý của mọi nhân sự từ HRM (chạy nền vài phút; mỗi sáng 05:00 cũng tự chạy). */
export function ManagerSyncButton() {
  const { data: status } = useManagerSync(true)
  const start = useStartManagerSync()
  const running = !!status?.running || start.isPending
  const progress = status?.running && status.total > 0 ? ` ${status.done}/${status.total}` : ''
  const last = !status?.running && status?.finishedAt ? `Lần cuối ${formatDateTime(status.finishedAt)}` : undefined

  return (
    <Button
      variant="outline"
      size="sm"
      className="pointer-coarse:h-10"
      onClick={() => start.mutate()}
      disabled={running || status?.hrmEnabled === false}
      title={status?.hrmEnabled === false ? 'Chưa kết nối HRM' : last}
    >
      {running ? <Loader2 className="animate-spin" /> : <RefreshCw />}
      {running ? `Đang đọc từ HRM${progress}` : 'Lấy người quản lý từ HRM'}
    </Button>
  )
}
