import type { User } from '@/features/auth/auth.types'
import type { FaceMe } from '@/features/face/face.types'

export type AttendanceSlot =
  | 'morning_in'
  | 'morning_out'
  | 'afternoon_in'
  | 'afternoon_out'
  | 'evening_in'
  | 'evening_out'
  | 'overtime_in'
  | 'overtime_out'
export type ShiftKey = 'morning' | 'afternoon'

export interface ShiftRecord {
  inAt: string | null
  outAt: string | null
  lateMinutes: number | null
  earlyMinutes: number | null
  workedMinutes: number | null
}

export interface AttendancePunch {
  slot: AttendanceSlot
  at: string
  note: string | null
  /** Khoảng cách tới công ty lúc chấm (mét), null nếu không kiểm tra GPS. */
  distanceMeters: number | null
  /** Giờ / ngày máy tính lúc chấm, vd "09:18" và "04/11". */
  screenTime: string | null
  screenDate: string | null
  faceScore: number | null
  sceneScore: number | null
  floorNote: string | null
}

export interface AttendanceRecord {
  id: string
  workDate: string
  morning: ShiftRecord
  afternoon: ShiftRecord
  /** Ca tối (bộ phận có ca tối). Bản ghi cũ không có. */
  evening?: ShiftRecord | null
  workedMinutes: number | null
  /** Tổng phút muộn của các ca. */
  lateMinutes: number
  /** Số ca đi muộn trong ngày (0–3). */
  lateCount: number
  earlyCount: number
  /** Tăng ca trong ngày. Không cộng vào công ca sáng/chiều. */
  overtime?: { inAt: string | null; outAt: string | null; workedMinutes: number | null } | null
  /** Mỗi lượt chấm đều kèm ảnh. */
  punches: AttendancePunch[]
}

export interface WorkSchedule {
  timezone: string
  morningStart: string
  morningEnd: string
  afternoonStart: string
  afternoonEnd: string
  evening: { start: string; end: string } | null
  /** Giờ về thứ 7 (và Chủ nhật làm bù cho thứ 7), null = như ngày thường. */
  saturdayEnd?: string | null
  canPickShift?: boolean
}

export interface Geofence {
  latitude: number
  longitude: number
  radiusMeters: number
  maxAccuracyMeters: number
}

export interface AttendanceToday {
  date: string
  serverTime: string
  schedule: WorkSchedule
  /** Hôm nay về theo giờ thứ 7 (`schedule.saturdayEnd`): thứ 7, hoặc Chủ nhật làm bù cho thứ 7. Máy chủ bản cũ không gửi. */
  saturdayHours?: boolean
  /** null = công ty chưa cấu hình vị trí, không kiểm tra GPS. */
  geofence: Geofence | null
  /** required=false hoặc thiếu = chưa ghi nhận IP Wi‑Fi công ty, chưa lọc. */
  officeWifi?: {
    required: boolean
    connected: boolean
    /** Đúng Wi‑Fi tầng được gán (admin/manager được cả 5 và 6). */
    floorMatch?: boolean
    clientIp?: string | null
    wifiFloor?: 4 | 5 | 6 | null
    assignedFloor?: 4 | 5 | 6 | 7 | null
  }
  record: AttendanceRecord | null
  /** null = đã chấm đủ trong ngày, hoặc chưa tới giờ lượt kế. */
  nextSlot: AttendanceSlot | null
  /** "HH:MM" khi lượt kế là vào ca chiều nhưng chưa tới giờ. */
  nextSlotOpensAt: string | null
  /** Livestream: cho tự chọn ca chiều hoặc ca tối trong giờ mở. */
  canPickShift: boolean
  /** Kinh doanh: từ 13:00 tự chọn ca chiều hoặc ca tối để chấm, giờ ca giữ nguyên. */
  salesPickShift?: boolean
  face: FaceMe
}

export interface AttendanceSummary {
  workDays: number
  /** Số ca đi muộn. */
  lateCount: number
  earlyLeaveCount: number
  totalWorkedMinutes: number
  totalLateMinutes: number
}

export interface AttendanceRange {
  summary: AttendanceSummary
  records: AttendanceRecord[]
}

export interface AttendanceDaily {
  date: string
  schedule: WorkSchedule
  summary: { total: number; present: number; late: number; absent: number }
  rows: { user: User; record: AttendanceRecord | null }[]
}

export const SLOT_LABEL: Record<AttendanceSlot, string> = {
  morning_in: 'Vào ca sáng',
  morning_out: 'Ra ca sáng',
  afternoon_in: 'Vào ca chiều',
  afternoon_out: 'Ra ca chiều',
  evening_in: 'Vào ca tối',
  evening_out: 'Ra ca tối',
  overtime_in: 'Vào tăng ca',
  overtime_out: 'Ra tăng ca',
}

export const SHIFT_LABEL: Record<ShiftKey, string> = { morning: 'Sáng', afternoon: 'Chiều' }
