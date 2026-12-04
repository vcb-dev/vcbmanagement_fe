export type LeaveStatus = 'over' | 'zero' | 'low' | 'none' | 'ok'

export interface LeaveSuggestion {
  days: number
  note: string
}

export interface AnnualLeaveRow {
  id: string
  year: number
  /** Phép cả năm: tự tính theo ngày đóng BHXH hoặc sửa tay. */
  entitledDays: number
  /** Số tháng đã tích phép tới tháng hiện tại: mỗi tháng, từ tháng bắt đầu tính phép, được 1 ngày ngay khi tháng bắt đầu. */
  accruedMonths: number
  /** Phép có đến nay = min(cả năm, số tháng đã tích). */
  accruedDays: number
  usedDays: number
  /** Có đến nay − đã nghỉ, âm khi nghỉ quá. */
  remainingDays: number
  months: number[]
  lockedMonths: number[]
  /** Tháng bắt đầu tính phép đang dùng (1 đến 13, 13 = chưa có phép năm này). */
  startMonth: number
  /** Tháng bắt đầu sửa tay; null = theo ngày đóng BHXH. */
  startMonthOverride: number | null
  /** Tháng bắt đầu suy từ ngày đóng BHXH (ngày 15 trở về trước tính từ tháng đó). */
  autoStartMonth: number
  status: LeaveStatus
  suggestion: LeaveSuggestion | null
  user: {
    id: string
    name: string
    departmentName: string | null
    employmentType: 'full_time' | 'part_time'
    contractStartDate: string | null
    isActive: boolean
  }
}

export interface LeaveCandidate {
  id: string
  name: string
  departmentName: string | null
  contractStartDate: string | null
  startMonth: number
  suggestion: LeaveSuggestion | null
}

/** `noleave`: chưa có phép năm đó (dòng chưa đóng BHXH / đóng sau năm, và nhân sự chưa có dòng phép). */
export type LeaveFilter = 'all' | 'low' | 'none' | 'noleave'
export type LeaveSort = 'added' | 'name' | 'remain' | 'used'

/**
 * Số dòng theo từng tab trên cả năm; `recordable` = số dòng ghi nghỉ phép được (có phép năm đó).
 * `missing` = nhân sự full-time đang làm chưa có dòng phép năm đó, đã tính trong `noleave`.
 */
export type LeaveCounts = Record<LeaveFilter | 'recordable' | 'missing', number>

export interface AnnualLeavePage {
  items: AnnualLeaveRow[]
  total: number
  page: number
  pageSize: number
  counts: LeaveCounts
}
