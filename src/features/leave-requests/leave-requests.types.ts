import type { EmploymentType, UserRole } from '@/features/auth/auth.types'

export type LeaveRequestType = 'leave' | 'late_arrival' | 'early_leave' | 'offsite'
export type LeaveRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'
/**
 * Đơn gửi đích danh người quản lý của người gửi trên VCB (ô "Người quản lý" ở hồ sơ nhân sự): trưởng nhóm phụ trách
 * (`leader`, cả khi admin / HR đặt tay) hay quản lý trực tiếp theo HRM; hoặc gửi chung Quản lý / HR (`manager`).
 */
export type LeaveRequestRoute = 'leader' | 'direct_manager' | 'manager'
/** `online`: làm việc online hưởng 80% lương (ca online vào cột Làm online 80% lương, không vào công máy);
 * `online_full`: làm việc online hưởng 100% lương, tính công như ngày đi làm bình thường. */
export type OffsiteWorkKind = 'store' | 'online' | 'outside' | 'online_full'
export type RequestShift = 'morning' | 'afternoon' | 'evening'

export interface PersonRef {
  id: string
  name: string
  role: UserRole
}

/** Phép năm trừ vào một tháng. */
export interface LeaveAllocation {
  year: number
  month: number
  days: number
}

export interface LeaveRequestAttachment {
  id: string
  fileName: string
  mimeType: string
  sizeBytes: number
}

export interface LeaveRequest {
  id: string
  type: LeaveRequestType
  status: LeaveRequestStatus
  reason: string
  startAt: string
  /** "YYYY-MM-DD" theo giờ công ty. */
  startDate: string
  /** "HH:mm" theo giờ công ty. */
  startTime: string
  /** Ngoài văn phòng: lúc kết thúc, "YYYY-MM-DD" và "HH:mm"; null = đến hết ngày bắt đầu. Máy chủ bản cũ không gửi. */
  endDate?: string | null
  endTime?: string | null
  startShift: RequestShift
  leaveDays: number | null
  deductAnnualLeave: boolean | null
  /** Nghỉ phép: số ngày nghỉ tính cả Chủ nhật (đơn của Kinh doanh). Máy chủ bản cũ không gửi. */
  includeSundays?: boolean
  handover: string | null
  hours: number | null
  offsiteKind: OffsiteWorkKind | null
  user: PersonRef & {
    email: string
    employmentType: EmploymentType
    department: { id: string; name: string } | null
  }
  approver: PersonRef | null
  /** Gửi ai duyệt; `routeNote` ghi vì sao không tới trưởng nhóm phụ trách. null = đơn cũ, trước khi có chọn người duyệt. */
  routedTo: LeaveRequestRoute | null
  routeNote: string | null
  /** Người nhận đơn đích danh, chọn lúc gửi theo người quản lý của người gửi trên VCB. */
  approvers: PersonRef[]
  reviewedBy: PersonRef | null
  reviewedAt: string | null
  reviewNote: string | null
  /** Phép đã trừ vào các tháng (đơn nghỉ có trừ phép đã duyệt). */
  leaveDeduction: LeaveAllocation[] | null
  attachments: LeaveRequestAttachment[]
  /** Lần sửa nội dung gần nhất; null = chưa sửa lần nào. Máy chủ bản cũ không gửi. */
  editedAt?: string | null
  editedBy?: PersonRef | null
  createdAt: string
}

export type LeaveBalanceInfo =
  | { year: number; exists: false }
  | {
      year: number
      exists: true
      entitledDays: number
      accruedMonths: number
      accruedDays: number
      usedDays: number
      remainingDays: number
    }

export interface LeaveRequestDetail extends LeaveRequest {
  /** Phép sẽ trừ (chưa duyệt) hoặc đã trừ (đã duyệt) theo tháng; null khi đơn không trừ phép. */
  leavePlan: LeaveAllocation[] | null
  leaveBalances: LeaveBalanceInfo[]
  /** Ngoài văn phòng: các ngày đơn tính, đã bỏ ngày nghỉ ở giữa; null với hình thức khác. Máy chủ bản cũ không gửi. */
  offsiteDates?: string[] | null
  /** Ngoài văn phòng của part-time: số phút theo giờ trên đơn; null khi không tính theo giờ. Máy chủ bản cũ không gửi. */
  offsiteMinutes?: number | null
  /** Đi muộn / về sớm: giờ chấm công của ca trong đơn; null khi ngày đó chưa có chấm công. */
  attendance: {
    shift: 'morning' | 'afternoon'
    inAt: string | null
    outAt: string | null
    lateMinutes: number | null
    /** Phút muộn còn tính khi đơn đi muộn được duyệt. */
    countedLateMinutes: number | null
    /** Phút được miễn khi đơn đi muộn được duyệt, trừ vào quỹ có phép của tháng. */
    excusedLateMinutes: number
    /** Quỹ phút đi muộn có phép của tháng còn lại ngay trước ca này, trên tổng `excuseQuota`. */
    excuseQuotaLeft: number
    excuseQuota: number
    earlyMinutes: number | null
    /** Phút về sớm còn tính khi đơn về sớm được duyệt (trừ số phút trên đơn). Máy chủ bản cũ không gửi. */
    countedEarlyMinutes?: number | null
  } | null
  canCancel: boolean
  canApprove: boolean
  canReject: boolean
  /** Người gửi sửa đơn đang chờ; admin, quản lý sửa đơn đã duyệt. Máy chủ bản cũ không gửi. */
  canEdit?: boolean
}

export type LeaveRequestCounts = Record<LeaveRequestStatus | 'all', number>

export interface LeaveRequestPage {
  items: LeaveRequest[]
  total: number
  page: number
  pageSize: number
  counts: LeaveRequestCounts
}

export interface LeaveRequestListParams {
  status?: LeaveRequestStatus
  type?: LeaveRequestType
  q?: string
  approver?: 'me'
  page: number
}

export interface ApproverOption {
  id: string
  name: string
  role: UserRole
  departmentName: string | null
}

export interface CreateLeaveRequestInput {
  type: LeaveRequestType
  reason: string
  startDate: string
  startTime: string
  leaveDays?: number
  deductAnnualLeave?: boolean
  handover?: string
  /** Đi muộn / về sớm: số phút xin phép. */
  minutes?: number
  offsiteKind?: OffsiteWorkKind
  /** Ngoài văn phòng: lúc kết thúc, "YYYY-MM-DD" và "HH:mm". */
  endDate?: string
  endTime?: string
  /** Bỏ trống khi ô chọn người duyệt đang ẩn. */
  approverId?: string
  acknowledged: boolean
  attachments: File[]
}

/** Sửa đơn: gửi lại cả form, `attachments` là file thêm mới. */
export interface UpdateLeaveRequestInput extends Omit<CreateLeaveRequestInput, 'approverId' | 'acknowledged'> {
  id: string
  /** Id các file đính kèm bỏ khỏi đơn. */
  removeAttachments: string[]
  /** `editedAt` của bản đang sửa, "" = chưa sửa lần nào: máy chủ báo lỗi nếu người khác vừa sửa. */
  seenEditedAt: string
}

/** Chuông thông báo: đơn chờ mình duyệt, và kết quả đơn của mình chưa xem. */
export interface LeaveNotifications {
  toReview: {
    /** Tổng số đơn chờ mình duyệt (danh sách chỉ lấy tối đa 30 đơn cũ nhất). */
    total: number
    items: {
      id: string
      type: LeaveRequestType
      /** "nghỉ phép 2 ngày từ 02/12", "đi muộn ca sáng 02/12 (1 giờ)"… */
      summary: string
      requester: string
      createdAt: string
      /** Trang duyệt mở sẵn đúng đơn này. */
      link: string
    }[]
  }
  decided: {
    id: string
    type: LeaveRequestType
    summary: string
    status: 'approved' | 'rejected'
    reviewer: string | null
    reviewNote: string | null
    reviewedAt: string
    /** Admin, quản lý vừa sửa đơn sau khi duyệt. Máy chủ bản cũ không gửi. */
    edited?: { at: string; by: string | null } | null
  }[]
}

/** Ngày khác mặc định trên lịch ngày nghỉ (mặc định chỉ Chủ nhật nghỉ), đều dạng "YYYY-MM-DD". */
export interface OffsiteCalendar {
  /** Ngày trong tuần được nghỉ: lễ, nghỉ bù. */
  daysOff: string[]
  /** Chủ nhật đi làm. */
  workingSundays: string[]
  /** Ngày lễ chính: Kinh doanh chỉ nghỉ các ngày này. */
  holidays: string[]
}

/** `GET /leave-requests/options`: hình thức được gửi và cách tính số ngày nghỉ của người dùng. */
export interface LeaveRequestOptions {
  offsiteAllowed: boolean
  /** Kinh doanh đi làm Chủ nhật: số ngày nghỉ tính cả Chủ nhật. Máy chủ bản cũ không gửi (bỏ Chủ nhật). */
  leaveIncludesSundays?: boolean
  /** Chủ nhật làm bù (công ty đi làm), "YYYY-MM-DD": đơn nghỉ tính như ngày thường. Máy chủ bản cũ không gửi. */
  makeupSundays?: string[]
  /** Các Chủ nhật trong `makeupSundays` làm bù cho thứ 7: về theo giờ thứ 7. Máy chủ bản cũ không gửi. */
  saturdayMakeups?: string[]
  /** Lịch ngày nghỉ, để đơn ngoài văn phòng nhiều ngày bỏ ngày nghỉ ở giữa. Máy chủ bản cũ không gửi. */
  calendar?: OffsiteCalendar
}

/** `GET /leave-requests/:id/edit-options`: như trên nhưng theo người gửi đơn, kèm giờ ca của người đó. */
export interface LeaveEditOptions extends LeaveRequestOptions {
  schedule: {
    morningStart: string
    morningEnd: string
    afternoonStart: string
    afternoonEnd: string
    evening: { start: string; end: string } | null
    saturdayEnd: string | null
  }
}

/** Quỹ phút đi muộn có phép của chính mình trong một tháng (GET /leave-requests/late-quota). */
export interface LateQuota {
  /** "YYYY-MM" */
  month: string
  /** Tổng quỹ mỗi tháng (60 phút). */
  quota: number
  /** Phút muộn thực tế đã trừ vào quỹ bởi các đơn đã duyệt. */
  used: number
  left: number
  /** Đơn xin đi muộn đang chờ duyệt trong tháng và tổng số phút đã xin (chưa trừ vào quỹ). */
  pendingCount: number
  pendingMinutes: number
}
