import { CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { formatOvertime } from '@/features/monthly-timesheets/monthly-timesheets.types'
import { getApiErrorMessage } from '@/lib/api-client'
import { formatMonth } from '@/lib/format'
import type { FullTimeSummary, TimesheetConfirmation } from './my-timesheet.types'
import { attentionNote } from './day-ledger'
import { useConfirmMyTimesheet } from './use-my-timesheet'

const num = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })

/** Nút xác nhận công tháng; chỉ hiện trong kỳ xác nhận (MonthActions lo phần trước và sau kỳ). */
export function ConfirmTimesheetButton({
  month,
  confirmation,
  summary,
  attention = 0,
  onPerfectAttendance,
  className,
}: {
  month: string
  confirmation: TimesheetConfirmation
  summary: FullTimeSummary
  /** Số ngày cần chú ý, nhắc lại trong hộp xác nhận. */
  attention?: number
  /** Vừa xác nhận xong một tháng đạt chuyên cần: trang mở popup chúc mừng (thay cho thông báo đã xác nhận). */
  onPerfectAttendance?: () => void
  className?: string
}) {
  const [asking, setAsking] = useState(false)
  const confirm = useConfirmMyTimesheet(() => {
    setAsking(false)
    if (summary.perfectAttendance && onPerfectAttendance) onPerfectAttendance()
    else toast.success(`Đã xác nhận công ${formatMonth(month).toLowerCase()}`)
  })

  function submit() {
    confirm.mutate(
      { month, version: confirmation.version },
      {
        onError: (err) => {
          setAsking(false)
          toast.error(getApiErrorMessage(err))
        },
      },
    )
  }

  return (
    <>
      <Button className={className} disabled={!confirmation.canConfirm || confirm.isPending} onClick={() => setAsking(true)}>
        <CircleCheck />
        Xác nhận công đúng
      </Button>
      <ConfirmDialog
        open={asking}
        title={`Xác nhận công ${formatMonth(month).toLowerCase()}?`}
        description={`${attentionNote(attention)}Tổng công ${num(summary.totalWorkdays)} / ${num(summary.standardWorkdays)} công chuẩn${summary.sundayAddedWorkdays ? ` (gồm ${num(summary.sundayAddedWorkdays)} công tăng ca Chủ nhật)` : ''}, tăng ca ${formatOvertime(summary.overtimeWorkdays)} giờ${summary.sundayOvertimeWorkdays > 0 ? `, tăng ca Chủ nhật ${num(summary.sundayOvertimeWorkdays)} công` : ''}, phép ${num(summary.leaveWorkdays)} ngày. Sau khi xác nhận, nếu số liệu thay đổi bạn sẽ cần xác nhận lại.`}
        confirmLabel="Xác nhận"
        variant="default"
        pending={confirm.isPending}
        onConfirm={submit}
        onCancel={() => setAsking(false)}
      />
    </>
  )
}
