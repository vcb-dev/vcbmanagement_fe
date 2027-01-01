import type { AttendanceRecord, ShiftRecord, WorkSchedule } from '@/features/attendance/attendance.types'
import type { EmploymentType, User } from '@/features/auth/auth.types'
import type { PartTimeMonthSummary, PartTimeSheetRef } from '@/features/part-time/part-time.types'

/** Giờ ca của người dùng kèm bộ mốc đi muộn áp dụng trong tháng. */
export interface TimesheetSchedule extends WorkSchedule {
  /** Bộ mốc đi muộn (phút, tăng dần). Rỗng = chưa cấu hình. */
  lateThresholds: number[]
}

export interface DayShift extends ShiftRecord {
  /** Lần đi muộn này thuộc mốc thứ mấy (từ 1), null nếu không muộn hoặc chưa cấu hình mốc. */
  lateLevel: number | null
}

/** Lần quản lý bổ sung hoặc sửa giờ của một ngày. */
export interface DayAdjustment {
  note: string
  adjustedAt: string
  adjustedBy: Pick<User, 'id' | 'email' | 'fullName'>
}

/** Một ngày chấm công trên các màn công: giờ đang dùng, mốc đi muộn từng ca, lần bổ sung giờ nếu có. */
export interface DayRecord extends Omit<AttendanceRecord, 'morning' | 'afternoon' | 'evening'> {
  morning: DayShift
  afternoon: DayShift
  /** Ca tối (bộ phận có ca tối); null khi ngày đó không chấm ca tối. */
  evening?: DayShift | null
  /** null khi giờ là giờ chấm gốc. Các lượt chấm ở `punches` luôn là lượt gốc. */
  adjustment: DayAdjustment | null
}

export interface FullTimeSummary {
  machineWorkdays: number
  onlineWorkdays: number
  holidayWorkdays: number
  leaveWorkdays: number
  /** Xin muộn / về sớm / ra ngoài, không cộng vào tổng công. */
  excusedWorkdays: number
  /** Tổng giờ tăng ca của tháng (tên field giữ từ trước). Chỉ để hiển thị, không cộng vào tổng công. */
  overtimeWorkdays: number
  /** Tăng ca từng ngày do quản lý nhập (giờ), cộng lại bằng `overtimeWorkdays`. */
  overtimeDays: OvertimeDay[]
  /** Công tăng ca Chủ nhật của Kinh doanh (công, không phải giờ), không cộng vào tổng công. */
  sundayOvertimeWorkdays: number
  /** Tăng ca Chủ nhật đang ở đâu, để giải thích vì sao có hoặc chưa có. Máy chủ bản cũ chưa trả trường này. */
  sundayOvertime?: SundayOvertimeStatus
  totalWorkdays: number
  /** Công chuẩn: số ngày đi làm theo lịch ngày nghỉ của tháng; Kinh doanh = số ngày trong tháng − 4 − số ngày lễ chính. */
  standardWorkdays: number
  /**
   * Các ngày nghỉ của tháng theo lịch ngày nghỉ (Chủ nhật nghỉ, ngày lễ…), kèm ghi chú nếu có.
   * `makeupBy`: ngày nghỉ bù, Chủ nhật làm bù cho ngày này (máy chủ bản cũ không gửi).
   * Kinh doanh đi làm cả Chủ nhật nên chỉ có ngày lễ chính.
   */
  daysOff: { date: string; note: string | null; makeupBy?: string | null }[]
  /**
   * Chủ nhật làm bù chạm tới tháng này: `date` là Chủ nhật đi làm, `makeupFor` là ngày nghỉ được bù. Công của `date` tính vào
   * tháng của `makeupFor`. Kinh doanh không áp dụng (rỗng). Máy chủ bản cũ không gửi.
   */
  makeups?: { date: string; makeupFor: string }[]
  /** Đạt chuyên cần của tháng; null khi tháng chưa kết thúc nên chưa xét. Máy chủ bản cũ không gửi. */
  perfectAttendance?: boolean | null
}

export interface SundayOvertimeStatus {
  /** Bộ phận được tính tăng ca Chủ nhật (Kinh doanh). */
  applies: boolean
  /** Số ca có chấm công vào Chủ nhật trong tháng. */
  shifts: number
  /** Công tăng ca của các ca đó (0,25 công mỗi ca), được tính khi đủ công chuẩn. */
  potentialWorkdays: number
  /** Công đi làm: công máy + làm online, không gồm phép và ngày lễ. Máy chủ bản cũ không gửi. */
  workedWorkdays?: number
  /** Công chuẩn Kinh doanh (số ngày trong tháng − 4 − số ngày lễ chính). Máy chủ bản cũ không gửi. */
  standardWorkdays?: number
  /** Công đi làm đã đủ công chuẩn Kinh doanh. */
  reachedStandard: boolean
}

export interface OvertimeDay {
  /** "YYYY-MM-DD" */
  date: string
  workdays: number
}

export interface PartTimeSummary {
  onlineHours: number
  offlineHours: number
  totalHours: number
}

export interface LeaveSummary {
  year: number
  /** Phép cả năm. */
  entitledDays: number
  /** Số tháng đã tích phép tới tháng đang chạy (kể cả tháng đang chạy, từ tháng bắt đầu tính phép). */
  accruedMonths: number
  /** Phép có đến nay: mỗi tháng (từ tháng bắt đầu tính phép) được 1 ngày ngay khi tháng bắt đầu, không vượt cả năm. */
  accruedDays: number
  usedDays: number
  /** Có đến nay − đã nghỉ. */
  remainingDays: number
  usedInMonth: number
  /** Số ngày phép đã nghỉ của từng tháng (1–12), chỉ các tháng có nghỉ. */
  months: { month: number; usedDays: number }[]
}

export interface LateLevelCount {
  /** Mốc thứ mấy, từ 1. */
  level: number
  fromMinutes: number
  /** null = mốc cuối, không có giới hạn trên. */
  toMinutes: number | null
  count: number
}

export type ConfirmationStatus = 'pending' | 'confirmed' | 'disputed'

/** Xác nhận công tháng của bản chốt (toàn thời gian hoặc part-time). */
export interface TimesheetConfirmation {
  status: ConfirmationStatus
  confirmedAt: string | null
  /** Tháng đã kết thúc và đang chờ xác nhận. */
  canConfirm: boolean
  /** Lý do chưa xác nhận được, null khi xác nhận được hoặc đã xác nhận. */
  reason: string | null
  /** Gửi kèm khi xác nhận, để chắc số chưa đổi từ lúc xem. */
  version: string
}

export interface MyTimesheet {
  month: string
  /**
   * Tháng đã có bản chốt công. Bản chốt tự tạo và tự cập nhật theo chấm công,
   * nên `false` chỉ còn khi tài khoản chưa có trong tháng đó, hoặc part-time chưa gán bộ phận.
   */
  closed: boolean
  profile: {
    fullName: string | null
    email: string
    employmentType: EmploymentType
    department: { id: string; name: string } | null
    contractStartDate: string | null
  }
  schedule: TimesheetSchedule
  attendance: {
    workDays: number
    lateCount: number
    lateMinutes: number
    /** Số lần đi muộn theo từng mốc. Rỗng khi chưa cấu hình mốc. */
    lateLevels: LateLevelCount[]
    missingPunchCount: number
  }
  /** Từng ngày có chấm công trong tháng, mới nhất trước. */
  records: DayRecord[]
  /**
   * Ngày có đơn làm việc ngoài văn phòng đã duyệt: từ `from` ("HH:mm") đến hết ngày được tính công. Máy chủ bản cũ không có.
   * `onlineFrom`: giờ bắt đầu đơn làm việc online trong ngày (ca chưa chấm từ giờ đó là công làm online, không vào công máy).
   */
  offsiteDays?: OffsiteDay[]
  /**
   * Ngày nghỉ phép có trừ phép năm theo đơn đã duyệt. Ca nghỉ phép chỉ tính công phép: lượt chấm ở ca đó (đi làm sớm
   * hơn ngày trong đơn) không tính công máy, đi muộn, thiếu chấm. Máy chủ bản cũ không có.
   */
  leaveDays?: LeaveDay[]
  fullTime: FullTimeSummary | null
  partTime: PartTimeSummary | null
  leave: LeaveSummary | null
  sheet: PartTimeSheetRef | null
  live: PartTimeMonthSummary | null
  /** null = tài khoản không có bản chốt của tháng này. */
  confirmation: TimesheetConfirmation | null
}

/** Phần ngày nghỉ phép: cả ngày, buổi sáng (ca sáng) hoặc buổi chiều (ca chiều và ca tối). */
export type LeavePart = 'full' | 'morning' | 'afternoon'

/** Trạng thái ngắn của ngày nghỉ phép theo phần ngày. */
export const LEAVE_PART_LABEL: Record<LeavePart, string> = {
  full: 'Nghỉ phép',
  morning: 'Nghỉ phép sáng',
  afternoon: 'Nghỉ phép chiều',
}

/** Ngày nghỉ phép có trừ phép năm theo đơn đã duyệt. */
export interface LeaveDay {
  date: string
  part: LeavePart
}

/**
 * Ngày có đơn làm việc ngoài văn phòng đã duyệt. `to` null / không có: đến hết ngày. `onlineFrom` null / không có: không có đơn làm việc online.
 */
export interface OffsiteDay {
  date: string
  from: string
  to?: string | null
  onlineFrom?: string | null
}
