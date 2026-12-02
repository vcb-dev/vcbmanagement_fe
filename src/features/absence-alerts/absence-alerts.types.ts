export type AlertShift = 'morning' | 'afternoon' | 'evening'

export const ALERT_SHIFT_LABEL: Record<AlertShift, string> = { morning: 'Ca sáng', afternoon: 'Ca chiều', evening: 'Ca tối' }

/** Lượt bị thiếu: chưa check-in ca, hoặc đã vào mà quên check-out. */
export type MissedKind = 'check_in' | 'check_out'

export interface AbsenceAlert {
  id: string
  shift: AlertShift
  kind: MissedKind
  /** Giờ phải có mặt (giờ vào ca, hoặc hết khoảng xin đi muộn), ISO. */
  dueAt: string
  /** Lúc gửi cảnh báo lần đầu, ISO. */
  alertedAt: string
  /** Lần báo gần nhất (nhắc lại mỗi 10 phút tới khi xác nhận), ISO. */
  lastNotifiedAt: string
  /** Số lần đã báo (lần đầu + các lần nhắc lại). */
  notifiedCount: number
  /** Số thiết bị đã nhận thông báo, cộng dồn qua các lần báo. */
  deliveredCount: number
  person: { id: string; fullName: string | null; email: string; department: string | null }
  /** null = chưa có người quản lý, cảnh báo gửi HR + admin. */
  manager: { id: string; fullName: string | null; email: string } | null
  /** Lần chấm đầu tiên của ca đó sau khi bị báo, ISO. null = vẫn chưa chấm. */
  punchedAt: string | null
  /** Đã xác nhận (thôi nhắc lại), ISO. */
  acknowledgedAt: string | null
  acknowledgedBy: { id: string; fullName: string | null; email: string } | null
}

export interface AbsenceAlertDay {
  /** "YYYY-MM-DD" */
  date: string
  /** Quản lý / HR / admin thấy mọi cảnh báo; người khác chỉ thấy nhân sự mình quản lý. */
  seesAll: boolean
  items: AbsenceAlert[]
}

export interface AbsenceAlertSummary {
  seesAll: boolean
  /** Số nhân sự đang hoạt động nhận mình làm người quản lý. */
  managedCount: number
  /** Được nhắc khi chính mình quên chấm công (full-time, không phải admin / quản lý). */
  getsReminders: boolean
}

/** Nhắc chính mình đang chờ bấm Đã nhận (vẫn còn thiếu lượt đó). */
export interface PendingReminder {
  id: string
  shift: AlertShift
  kind: MissedKind
  /** "HH:mm": giờ vào ca (check-in) hoặc giờ ra ca (check-out). */
  due: string
  /** Còn chấm bù được không: chưa hết ca (check-in) / chưa khoá lượt ra (check-out). */
  open: boolean
  /** Số lần đã nhắc. */
  sentCount: number
  firstSentAt: string
}

/** Cảnh báo về nhân sự gửi cho mình đang chờ bấm Đã nhận (nhân sự vẫn còn thiếu lượt đó). */
export interface PendingAlert {
  id: string
  shift: AlertShift
  kind: MissedKind
  due: string
  open: boolean
  notifiedCount: number
  firstNotifiedAt: string
  person: { id: string; name: string; department: string | null }
}

export interface PendingNotices {
  /** "YYYY-MM-DD" */
  date: string
  reminders: PendingReminder[]
  alerts: PendingAlert[]
}
