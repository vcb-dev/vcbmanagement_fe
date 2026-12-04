import type { EmploymentType, User, UserRole } from '@/features/auth/auth.types'

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Quản trị viên',
  manager: 'Quản lý',
  hr: 'HR',
  leader: 'Trưởng nhóm',
  staff: 'Nhân viên',
}

/** Thứ tự trong ô chọn vai trò. */
export const ROLE_OPTIONS: UserRole[] = ['admin', 'manager', 'hr', 'leader', 'staff']

/** Vào các màn quản lý. Khớp MANAGER_ROLES ở backend. */
export const MANAGER_ROLES: UserRole[] = ['admin', 'manager', 'hr']

/** Sửa hồ sơ, bộ phận, mốc đi muộn. HR có quyền này như admin. */
export const ADMIN_ROLES: UserRole[] = ['admin', 'hr']

export function isAdminRole(role: UserRole | undefined): boolean {
  return !!role && ADMIN_ROLES.includes(role)
}

/** Chấm công và đăng ký khuôn mặt: mọi vai trò, kể cả admin và HR (từ 30/11/2026). Khớp SELF_SERVICE_ROLES ở backend. */
export const SELF_SERVICE_ROLES: UserRole[] = ['admin', 'hr', 'manager', 'leader', 'staff']

/** Dùng các màn của nhân viên: Công của tôi, Feedback của tôi, Đơn của tôi. */
export const STAFF_ROLES: UserRole[] = ['staff', 'leader']

/**
 * Không bắt buộc chấm công (từ 03/12/2026): vẫn chấm được nếu muốn, nhưng không bị nhắc / báo quên chấm, không tính vắng,
 * thiếu chấm, đi muộn. Khớp ATTENDANCE_EXEMPT_ROLES ở backend.
 */
export const ATTENDANCE_EXEMPT_ROLES: UserRole[] = ['admin', 'manager']

export function isAttendanceExempt(role: UserRole | undefined): boolean {
  return !!role && ATTENDANCE_EXEMPT_ROLES.includes(role)
}

export function isManagerRole(role: UserRole | undefined): boolean {
  return !!role && MANAGER_ROLES.includes(role)
}

/**
 * Duyệt đơn xin phép: leader cùng các vai trò quản lý. Khớp LEAVE_REVIEWER_ROLES ở backend.
 * Tạm thời leader nào cũng thấy và duyệt được mọi đơn, trừ đơn của chính mình.
 */
export const LEAVE_REVIEWER_ROLES: UserRole[] = [...MANAGER_ROLES, 'leader']

export function isLeaveReviewer(role: UserRole | undefined): boolean {
  return !!role && LEAVE_REVIEWER_ROLES.includes(role)
}

export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
}

export function displayName(user: Pick<User, 'fullName' | 'email'>): string {
  return user.fullName?.trim() || user.email.split('@')[0]
}

export function initials(user: Pick<User, 'fullName' | 'email'>): string {
  const parts = displayName(user).split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)
  return letters.toUpperCase()
}
