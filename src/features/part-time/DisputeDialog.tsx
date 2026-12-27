import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useCreateFeedback } from '@/features/feedbacks/use-feedbacks'
import { AttachmentDropzone } from '@/features/leave-requests/AttachmentDropzone'
import { getApiErrorMessage } from '@/lib/api-client'

export function DisputeDialog({
  sheetId,
  sheetType = 'part_time',
  open,
  onOpenChange,
  initialContent = '',
}: {
  sheetId: string
  sheetType?: 'part_time' | 'full_time'
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Nội dung điền sẵn, vd ngày và ghi chú khi báo sai một ngày. Đổi `key` của dialog để nạp nội dung mới. */
  initialContent?: string
}) {
  const [content, setContent] = useState(initialContent)
  const [images, setImages] = useState<File[]>([])
  const createFeedback = useCreateFeedback()
  const isPending = createFeedback.isPending

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = content.trim()
    if (!trimmed) {
      toast.error('Nhập nội dung báo sai')
      return
    }
    if (trimmed.length > 2000) {
      toast.error('Nội dung báo sai tối đa 2000 ký tự')
      return
    }

    try {
      await createFeedback.mutateAsync({ sheetType, sheetId, content: trimmed, images })
      setContent('')
      setImages([])
      onOpenChange(false)
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Báo sai bản chốt công</DialogTitle>
            <DialogDescription>
              Nhập nội dung cần phản hồi hoặc thắc mắc về số liệu công trong tháng. Quản lý sẽ nhận được và phản hồi lại bạn.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-2">
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Ví dụ: Ngày 04/11 tôi làm online buổi chiều nhưng chưa thấy tính công."
              rows={4}
              autoFocus
              maxLength={2000}
              required
            />
            <div className="flex justify-end text-xs text-muted-foreground">
              <span>{content.length}/2000</span>
            </div>
            <Label>Hình ảnh (không bắt buộc)</Label>
            <AttachmentDropzone
              imageOnly
              files={images}
              onChange={setImages}
              onError={(message) => message && toast.error(message)}
              disabled={isPending}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Huỷ
            </Button>
            {/* Báo sai là hỏi lại quản lý, không phải thao tác xoá, nên dùng nút thường. */}
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Đang gửi...' : 'Gửi cho quản lý'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
