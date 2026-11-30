import type { EmploymentType, UserRole } from '@/features/auth/auth.types'

export interface UserProfile {
  id: string
  email: string
  fullName: string | null
  role: UserRole
  employmentType: EmploymentType
  department: { id: string; name: string } | null
  officeFloor: 4 | 5 | 6 | 7 | null
  /** "YYYY-MM-DD" */
  contractStartDate: string | null
  isActive: boolean
}

export interface UserProfileInput {
  role: UserRole
  departmentId: string | null
  employmentType: EmploymentType
  officeFloor: 4 | 5 | 6 | 7 | null
  contractStartDate: string | null
  /** false = ngừng hoạt động: không đăng nhập được, không bị nhắc chấm công. */
  isActive?: boolean
}
