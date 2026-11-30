import type { User } from '@/features/auth/auth.types'

export type FaceProfileStatus = 'pending' | 'approved' | 'rejected'
export type LivenessStep = 'center' | 'left' | 'right'

export interface FaceProfileSummary {
  status: FaceProfileStatus
  submittedAt: string
  reviewedAt: string | null
  rejectReason: string | null
  photoCount: number
  photoLabels: string[]
}

export type FaceReenrollStatus = 'pending' | 'approved' | 'rejected' | 'completed'

export interface FaceReenrollRow {
  id: string
  reason: string
  status: FaceReenrollStatus
  createdAt: string
  reviewedAt: string | null
  reviewNote: string | null
}

export interface FaceMe {
  required: boolean
  userId: string
  profile: FaceProfileSummary | null
  livenessExpiresAt: string | null
  reenroll: {
    current: FaceReenrollRow | null
    history: FaceReenrollRow[]
  }
}

export interface FaceReenrollAdminRow extends FaceReenrollRow {
  photoCount: number
  photoLabels: string[]
  photoUrls: string[]
  user: Pick<User, 'id' | 'email' | 'fullName' | 'role' | 'isActive'>
}

export interface FaceAdminRow {
  userId: string
  status: FaceProfileStatus
  submittedAt: string
  reviewedAt: string | null
  rejectReason: string | null
  photoCount: number
  photoLabels: string[]
  photoUrls: string[]
  user: Pick<User, 'id' | 'email' | 'fullName' | 'role' | 'isActive' | 'createdAt' | 'updatedAt'>
}

export type ScanKind = 'enroll' | 'liveness'

export const FACE_STATUS_LABEL: Record<FaceProfileStatus, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
}

export const REENROLL_STATUS_LABEL: Record<FaceReenrollStatus, string> = {
  pending: 'Chờ HR duyệt',
  approved: 'Được đăng ký lại',
  rejected: 'Từ chối',
  completed: 'Đã đăng ký lại',
}

export const STEP_LABEL: Record<LivenessStep, string> = {
  center: 'Nhìn thẳng vào camera',
  left: 'Quay mặt sang trái của bạn',
  right: 'Quay mặt sang phải của bạn',
}

export const ENROLL_STEPS = 3
