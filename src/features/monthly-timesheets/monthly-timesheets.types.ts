export type ConfirmationStatus = 'pending' | 'confirmed' | 'disputed'

/** Một dòng chốt công tháng của nhân sự toàn thời gian, tính bằng ngày công. */
export interface FullTimeTimesheetRow {
  id: string
  user: { id: string; email: string; fullName: string | null; isActive: boolean }
  department: { id: string; name: string } | null
  /**
   * Công chuẩn của người này: Kinh doanh = số ngày trong tháng − 4 − số ngày lễ chính, bộ phận khác theo lịch ngày nghỉ.
   * Máy chủ bản cũ không gửi (dùng công chuẩn chung của tháng).
   */
  standardWorkdays?: number
  // Tự động, tính lại từ chấm công mỗi lần tải.
  machineWorkdays: number
  missingPunchCount: number
  lateCount: number
  /** Tổng phút đi muộn của tháng; đã trừ phần được miễn nhờ đơn xin đi muộn (quỹ 60 phút có phép mỗi tháng). */
  lateMinutes: number
  /** Phút đi muộn đã trừ vào quỹ có phép của tháng. Máy chủ bản cũ không gửi. */
  excusedLateMinutes?: number
  /** Đạt chuyên cần (PERFECT_ATTENDANCE_RULE); null khi tháng chưa kết thúc nên chưa xét. Máy chủ bản cũ không gửi. */
  perfectAttendance?: boolean | null
  // Quản lý nhập.
  offsiteWorkdays: number
  /** Công nghỉ lễ: máy chủ tự cộng 1 công mỗi ngày lễ chính của tháng (màn Ngày nghỉ & công chuẩn), quản lý sửa được. */
  holidayWorkdays: number
  /** Xin muộn / về sớm / ra ngoài, không cộng vào tổng công. */
  excusedWorkdays: number
  leaveWorkdays: number
  /** Tổng các ngày tăng ca, không cộng vào tổng công. */
  overtimeWorkdays: number
  /**
   * Công tăng ca Chủ nhật của Kinh doanh (công, không phải giờ), tự tính: 0,25 công mỗi ca làm vào Chủ nhật, bù vào tổng
   * công cho đủ công chuẩn trước (`sundayAddedWorkdays`); đây là phần dư, không cộng vào tổng công.
   */
  sundayOvertimeWorkdays: number
  /** Phần công tăng ca Chủ nhật đã bù vào tổng công vì chưa đủ công chuẩn. Máy chủ bản cũ không gửi. */
  sundayAddedWorkdays?: number
  /** Công máy + làm online 80% lương + ngày lễ + phép + phần tăng ca Chủ nhật bù cho đủ công chuẩn (Kinh doanh). */
  totalWorkdays: number
  /** Phép năm của năm bản chốt; null = chưa có dòng phép năm, chưa ghi được công phép. */
  leave: {
    year: number
    /** Phép cả năm. */
    entitledDays: number
    /** Phép có đến nay: mỗi tháng (từ tháng bắt đầu tính phép) được 1 ngày ngay khi tháng bắt đầu, không vượt cả năm. */
    accruedDays: number
    /** Có đến nay trừ phép các tháng, âm khi đã nghỉ quá. Công phép lưu xong thì server tự trừ. */
    remainingDays: number
    /** Lý do chưa ghi thêm được công phép tháng này (chưa đóng BHXH, tháng trước ngày đóng BHXH); null = ghi được. */
    blockedReason: string | null
  } | null
  confirmationStatus: ConfirmationStatus
  /** Thời điểm nhân viên xác nhận, chỉ có khi đang ở trạng thái đã xác nhận. */
  confirmedAt: string | null
}

export interface FullTimeTimesheetReport {
  month: string
  /** `false` = tháng đang chạy, số liệu còn thay đổi theo chấm công. */
  monthEnded: boolean
  /** Số ngày đi làm theo lịch ngày nghỉ của tháng (màn Ngày nghỉ & công chuẩn). */
  standardWorkdays: number
  /** Công chuẩn Kinh doanh: số ngày trong tháng − 4 − số ngày lễ chính. Máy chủ bản cũ không gửi. */
  salesStandardWorkdays?: number
  summary: { total: number; confirmed: number; pending: number; disputed: number }
  rows: FullTimeTimesheetRow[]
}

export type ManualField = 'offsiteWorkdays' | 'holidayWorkdays' | 'excusedWorkdays' | 'leaveDays'

export type ManualInput = Partial<Record<ManualField, number>>

export interface OvertimeDay {
  date: string
  workdays: number
}

export interface OvertimeList {
  month: string
  items: OvertimeDay[]
}

export const MANUAL_FIELDS: { field: ManualField; label: string; short: string; hint: string }[] = [
  {
    field: 'offsiteWorkdays',
    label: 'Làm online 80% lương',
    short: 'Online 80%',
    hint: 'Tự cộng ca làm online 80% lương theo đơn đã duyệt, sửa được; cộng vào tổng công',
  },
  {
    field: 'holidayWorkdays',
    label: 'Công nghỉ lễ',
    short: 'Ngày lễ',
    hint: 'Tự cộng 1 công mỗi ngày lễ chính theo lịch ngày nghỉ, sửa được; cộng vào tổng công',
  },
  { field: 'excusedWorkdays', label: 'Xin muộn / về sớm / ra ngoài', short: 'Xin phép', hint: 'Không cộng vào tổng công' },
  { field: 'leaveDays', label: 'Công phép', short: 'Phép', hint: 'Tự trừ vào phép năm, cộng vào tổng công' },
]

/** Giá trị đang lưu của ô quản lý nhập. Công phép đọc từ phép tháng. */
export function manualValue(row: FullTimeTimesheetRow, field: ManualField): number {
  return field === 'leaveDays' ? row.leaveWorkdays : row[field]
}

/** Lý do khoá ô công phép, undefined khi sửa được. Tháng đã có phép thì vẫn mở để giảm hoặc bỏ. */
export function leaveLockReason(row: FullTimeTimesheetRow): string | undefined {
  if (!row.leave) return 'Chưa có phép năm của nhân sự này, thêm ở màn Phép năm trước khi ghi công phép'
  if (row.leave.blockedReason && row.leaveWorkdays === 0) return row.leave.blockedReason
  return undefined
}

/** "Phép năm 2026 còn 4 / 10 ngày có đến nay (cả năm 12)", hoặc "đã nghỉ quá 1,5 ngày" khi còn lại âm. */
export function leaveBalanceText(leave: NonNullable<FullTimeTimesheetRow['leave']>): string {
  const head = `Phép năm ${leave.year}`
  const year = `cả năm ${leave.entitledDays}`
  return leave.remainingDays < 0
    ? `${head}: có đến nay ${leave.accruedDays} ngày (${year}), đã nghỉ quá ${formatWorkdays(-leave.remainingDays)} ngày`
    : `${head} còn ${formatWorkdays(leave.remainingDays)} / ${leave.accruedDays} ngày có đến nay (${year})`
}

export const isOverLeave = (row: FullTimeTimesheetRow) => !!row.leave && row.leave.remainingDays < 0

export const STATUS_LABEL: Record<ConfirmationStatus, string> = {
  confirmed: 'Đã xác nhận',
  pending: 'Chờ xác nhận',
  disputed: 'Báo sai công',
}

export const STATUS_TONE: Record<ConfirmationStatus, string> = {
  confirmed: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  pending: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  disputed: 'bg-destructive/10 text-destructive',
}

export const formatWorkdays = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })

/** Giải thích tăng ca Chủ nhật (công) của Kinh doanh, dùng cho tiêu đề cột và chú thích. */
export const SUNDAY_OVERTIME_HINT =
  'Kinh doanh: 0,25 công mỗi ca làm vào Chủ nhật (1 ca 0,25 · 2 ca 0,5 · 3 ca 0,75), bù vào tổng công tới khi đủ công chuẩn (số ngày trong tháng − 4 − ngày lễ), phần dư mới là Tăng ca CN. Tự tính'

/** Tăng ca tính bằng giờ, lưu tới 3 chữ số thập phân, vd 1,5 = 1 giờ 30 phút, 0,25 = 15 phút. */
export const formatOvertime = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

/** "1,5" hoặc "1.5" → 1.5; ô trống là 0. Trả về null khi không phải số hợp lệ trong khoảng cho phép. */
export function parseWorkdays(raw: string, field: ManualField): number | null {
  const text = raw.trim().replace(',', '.')
  if (text === '') return 0
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(text)) return null
  const value = Number(text)
  if (value > 31) return null
  if (field === 'leaveDays' && !Number.isInteger(value * 2)) return null
  return value
}
