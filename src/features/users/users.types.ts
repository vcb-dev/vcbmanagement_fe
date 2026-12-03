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
  fullName?: string
  /** Email Google để đăng nhập; đổi thì người này đăng nhập bằng email mới. */
  email?: string
  role: UserRole
  departmentId: string | null
  employmentType: EmploymentType
  officeFloor: 4 | 5 | 6 | 7 | null
  contractStartDate: string | null
  /** false = ngừng hoạt động: không đăng nhập được, không bị nhắc chấm công. */
  isActive?: boolean
}

/** Thêm nhân sự: các ô như hộp thoại Sửa (tài khoản mới luôn đang hoạt động), họ tên và email đăng nhập bằng Google. */
export interface CreateUserProfileInput extends Omit<UserProfileInput, 'isActive' | 'fullName' | 'email'> {
  email: string
  /** Bắt buộc: đăng nhập Google không ghi họ tên. */
  fullName: string
}
