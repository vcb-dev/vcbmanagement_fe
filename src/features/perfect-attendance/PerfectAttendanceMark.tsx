import { Award } from 'lucide-react'
import { formatMonth } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PERFECT_ATTENDANCE_RULE } from './perfect-attendance.types'

const num = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })

/** Dấu đạt chuyên cần cạnh tên nhân sự ở Chốt công tháng. `compact` chỉ hiện biểu tượng (ô tên trên bảng hẹp). */
export function PerfectAttendanceMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span
      title={`Đạt chuyên cần: ${PERFECT_ATTENDANCE_RULE}`}
      className={cn('inline-flex shrink-0 items-center gap-1 text-xs font-medium whitespace-nowrap text-emerald-700 dark:text-emerald-400', className)}
    >
      <Award aria-hidden className="size-3.5" />
      <span className={cn(compact && 'sr-only')}>Đạt chuyên cần</span>
    </span>
  )
}

/** Dòng báo ở Công của tôi khi tháng đang xem đạt chuyên cần. */
export function PerfectAttendanceBanner({ month, machineWorkdays, standardWorkdays }: { month: string; machineWorkdays: number; standardWorkdays: number }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-[13px] leading-5">
      <Award aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
      <span className="min-w-0">
        <b className="font-medium text-emerald-800 dark:text-emerald-300">Bạn đạt chuyên cần {formatMonth(month).toLowerCase()}</b>
        <span className="text-muted-foreground">
          : công máy {num(machineWorkdays)} / {num(standardWorkdays)} công chuẩn, không quên in/out, không đi muộn, không dùng quỹ đi muộn.
        </span>
      </span>
    </p>
  )
}
