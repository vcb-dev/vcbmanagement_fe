import { AlarmClock, CalendarCheck2, ClockPlus, TimerOff } from 'lucide-react'
import { MonthNav } from '@/components/month-nav'
import { StatCard } from '@/components/stat-card'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAttendanceMonth } from '@/features/attendance/use-attendance'
import { useMyTimesheet } from '@/features/my-timesheet/use-my-timesheet'
import { formatDuration, formatMonth } from '@/lib/format'

/** "2,5 giờ": giờ tăng ca giữ tới 3 chữ số lẻ như màn Tăng ca. */
export const overtimeHoursLabel = (hours: number) => `${hours.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} giờ`

/**
 * Tổng hợp chấm công của tháng đang xem: ngày công, giờ tăng ca (đã duyệt), đi muộn, số lần không check-in / check-out.
 * Tăng ca và không in/out lấy từ `/timesheets/me` (cùng lần gọi với trang Công của tôi).
 */
export function AttendanceMonthSummary({
  month,
  maxMonth,
  onMonthChange,
}: {
  month: string
  maxMonth: string
  onMonthChange: (month: string) => void
}) {
  const { data, isPending } = useAttendanceMonth(month)
  const summary = data?.summary
  const sheet = useMyTimesheet(month)
  const sheetData = sheet.data?.month === month ? sheet.data : undefined
  const sheetLoading = !sheetData && (sheet.isPending || sheet.isFetching)

  return (
    <Card>
      <CardHeader className="max-sm:grid-cols-1">
        <CardTitle>Tổng hợp {formatMonth(month).toLowerCase()}</CardTitle>
        <CardDescription>Số liệu chấm công của bạn trong tháng</CardDescription>
        <CardAction className="max-sm:col-start-1 max-sm:row-auto max-sm:justify-self-start">
          <MonthNav month={month} max={maxMonth} onChange={onMonthChange} className="hidden sm:flex" />
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={CalendarCheck2} label="Ngày công" value={`${summary?.workDays ?? 0} ngày`} tone="indigo" loading={isPending} />
        <StatCard
          icon={ClockPlus}
          label="Tổng giờ tăng ca"
          value={overtimeHoursLabel(sheetData?.fullTime?.overtimeWorkdays ?? 0)}
          hint="Chỉ tính tăng ca đã được duyệt"
          tone="emerald"
          loading={sheetLoading}
        />
        <StatCard
          icon={AlarmClock}
          label="Đi muộn"
          value={`${summary?.lateCount ?? 0} lần`}
          hint={`Tổng ${formatDuration(summary?.totalLateMinutes ?? 0)}`}
          tone="amber"
          loading={isPending}
        />
        <StatCard
          icon={TimerOff}
          label="Không in/out"
          value={`${sheetData?.attendance.missingPunchCount ?? 0} lần`}
          hint="Quên check-in hoặc check-out"
          tone="rose"
          loading={sheetLoading}
        />
      </CardContent>
    </Card>
  )
}
