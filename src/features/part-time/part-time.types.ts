import type { UserRole } from '@/features/auth/auth.types'
import type { OffsiteWorkKind } from '@/features/leave-requests/leave-requests.types'
import type { LateLevelCount } from '@/features/my-timesheet/my-timesheet.types'
import { formatOffsiteSpan } from '@/lib/format'

export type WorkShift = 'morning' | 'afternoon' | 'evening'
export type SheetStatus = 'pending' | 'confirmed' | 'disputed'
/** Mới gửi → Đã xử lý khi quản lý trả lời; nhân viên trả lời lại thì về Mới gửi. */
export type FeedbackStatus = 'open' | 'resolved'

export interface PartTimeShiftView {
  shift: WorkShift
  /** `leaveFrom`: thứ 7 được về từ giờ này, không tính về sớm; giờ làm vẫn tính tới `end` nếu ở lại. */
  window: { start: string; end: string; leaveFrom?: string }
  mode: 'offline' | 'online' | 'none'
  /** `request`: giờ theo đơn làm ngoài văn phòng đã duyệt (xem trường `request`). */
  source: 'machine' | 'manual' | 'request' | null
  inAt: string | null
  outAt: string | null
  minutes: number
  lateMinutes: number
  lateLevel: number | null
  earlyMinutes: number
  missing: boolean
  inProgress: boolean
  entry: {
    id: string
    kind: 'online' | 'manual'
    hours: number
    note: string
    recordedBy: { id: string; name: string }
    updatedAt: string
  } | null
  /** Khoảng của đơn làm ngoài văn phòng trong ngày ("HH:mm", `to` null = đến hết ngày). Máy chủ bản cũ không gửi. */
  request?: { from: string; to: string | null; kind: OffsiteWorkKind }
}

export interface PartTimeDayView {
  date: string // "YYYY-MM-DD"
  shifts: PartTimeShiftView[]
  offlineMinutes: number
  onlineMinutes: number
  lateCount: number
  missingCount: number
}

export interface PartTimeMonthSummary {
  offlineHours: number
  onlineHours: number
  totalHours: number
  lateCount: number
  lateLevels: LateLevelCount[]
  missingPunchCount: number
}

export interface PartTimeSheetRef {
  id: string
  status: SheetStatus
  openFeedbackCount: number
}

export interface PartTimeSheetRow {
  user: {
    id: string
    name: string
    email: string
    isActive: boolean
  }
  department: {
    id: string
    name: string
  } | null
  live: PartTimeMonthSummary | null
  sheet: {
    id: string
    status: SheetStatus
    offlineHours: number
    onlineHours: number
    lateCount: number
    missingPunchCount: number
    onlineMonthly: boolean
  } | null
  outdated: boolean
  openFeedbackCount: number
  skipReason: string | null
}

export interface CloseMonthResult {
  closed: number
  unchanged: number
  skipped: {
    userId: string
    name: string
    reason: string
  }[]
}

export interface ShiftEntryInput {
  userId: string
  workDate: string
  shift: WorkShift
  kind: 'online' | 'manual'
  hours: number
  note?: string
}

export interface PartTimeGridRow {
  user: {
    id: string
    name: string
    email: string
    isActive: boolean
  }
  department: {
    id: string
    name: string
  } | null
  skipReason: string | null
  days: { date: string; shifts: PartTimeShiftView[] }[]
  totalHours: number
}

/** Ảnh kèm feedback hoặc kèm câu trả lời, xem qua `feedbackImageUrl`. */
export interface FeedbackAttachmentView {
  id: string
}

export interface FeedbackReplyView {
  id: string
  content: string
  status: FeedbackStatus
  createdAt: string
  attachments: FeedbackAttachmentView[]
  user: {
    id: string
    name: string
    role: UserRole
  }
}

export interface FeedbackView {
  id: string
  content: string
  status: FeedbackStatus
  createdAt: string
  attachments: FeedbackAttachmentView[]
  replies: FeedbackReplyView[]
}

/** Giờ ca để hiển thị, vd "13:20–17:20" hoặc thứ 7 "13:20–17:20, được về từ 16:00". */
export function windowLabel({ start, end, leaveFrom }: PartTimeShiftView['window']): string {
  return `${start}–${end}${leaveFrom ? `, được về từ ${leaveFrom}` : ''}`
}

/** "theo đơn 08:00–12:00" khi ca tính giờ theo đơn làm ngoài văn phòng, null khi không. */
export function requestNote({ request }: Pick<PartTimeShiftView, 'request'>): string | null {
  return request ? `theo đơn ${formatOffsiteSpan(request.from, request.to)}` : null
}

export const SHIFT_LABEL: Record<WorkShift, string> = {
  morning: 'Ca sáng',
  afternoon: 'Ca chiều',
  evening: 'Ca tối',
}

export const SHEET_STATUS_LABEL: Record<SheetStatus, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  disputed: 'Đang báo sai',
}

export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = {
  open: 'Mới gửi',
  resolved: 'Đã xử lý',
}
