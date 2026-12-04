import type { Paginated } from '@/lib/pagination'

export type OvertimeApprovalStatus = 'pending' | 'approved' | 'rejected'

export interface OvertimeApprovalPunch {
  slot: 'overtime_in' | 'overtime_out'
  at: string
  note: string | null
}

/** Một ngày tăng ca gửi duyệt (BE: OvertimeApprovalsService.view). */
export interface OvertimeApproval {
  id: string
  attendanceId: string
  workDate: string
  status: OvertimeApprovalStatus
  user: { id: string; fullName: string | null; email: string; department: string | null }
  overtime: {
    inAt: string | null
    outAt: string | null
    workedMinutes: number
    /** Giờ tính vào tăng ca khi được duyệt (đã nhân 1,25). */
    hours: number
  }
  punches: OvertimeApprovalPunch[]
  /** Lúc nhân sự tích cam kết giờ tăng ca chính xác và check-out tăng ca. */
  committedAt: string
  routedTo: 'leader' | 'direct_manager' | 'manager'
  routeNote: string | null
  approver: { id: string; name: string } | null
  reviewedBy: { id: string; name: string } | null
  reviewedAt: string | null
  reviewNote: string | null
  createdAt: string
  /** Người xem duyệt / từ chối được dòng này. */
  canReview: boolean
}

export interface OvertimeApprovalPage extends Paginated<OvertimeApproval> {
  counts: Record<OvertimeApprovalStatus | 'all', number>
}

export interface OvertimeApprovalListParams {
  status?: OvertimeApprovalStatus
  q?: string
  approver?: 'me'
  page: number
}

/** Chuông thông báo: tăng ca chờ mình duyệt và kết quả duyệt tăng ca của mình chưa xem. */
export interface OvertimeNotifications {
  toReview: {
    total: number
    items: { id: string; summary: string; requester: string; createdAt: string; link: string }[]
  }
  decided: {
    id: string
    summary: string
    status: 'approved' | 'rejected'
    reviewer: string | null
    reviewNote: string | null
    reviewedAt: string
  }[]
}
