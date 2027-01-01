/**
 * Thông báo đạt chuyên cần của một tháng đã kết thúc: đủ công chuẩn bằng công máy, không quên in/out, không đi muộn và không
 * dùng quỹ đi muộn có phép. `achieved`: của chính mình. `summary`: số người đạt, cho admin / quản lý / HR.
 */
export type PerfectAttendanceNotice = { id: string; month: string; createdAt: string } & (
  | { kind: 'achieved'; machineWorkdays: number; standardWorkdays: number }
  | { kind: 'summary'; count: number }
)

/** Giá trị `filter` trên URL của Chốt công tháng để mở sẵn bộ lọc Đạt chuyên cần. */
export const PERFECT_ATTENDANCE_FILTER = 'perfect-attendance'

export const perfectAttendanceListLink = (month: string) => `/monthly-timesheets?month=${month}&filter=${PERFECT_ATTENDANCE_FILTER}`

export const PERFECT_ATTENDANCE_RULE =
  'Công máy đủ công chuẩn, không thiếu in/out lần nào, không đi muộn ca nào và không dùng quỹ 60 phút đi muộn có phép'
