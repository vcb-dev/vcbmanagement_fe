export interface LiveMonitorShift {
  shift: 'morning' | 'afternoon' | 'evening'
  inAt: string | null
  outAt: string | null
  workedMinutes: number | null
}

export type LiveReviewStatus = 'confirmed' | 'cancelled' | 'edited'

export interface LiveReview {
  id: string
  status: LiveReviewStatus
  note: string | null
  reviewedAt: string
}

export interface LiveMonitorRow {
  attendanceId: string
  userId: string
  fullName: string | null
  workDate: string
  shifts: LiveMonitorShift[]
  totalMinutes: number
  workdays: number
  flagged: boolean
  missingPunch: boolean
  review: LiveReview | null
}

export interface LiveMonitorData {
  month: string
  rows: LiveMonitorRow[]
}
