import type { UserRole } from '@/features/auth/auth.types'
import type { Paginated } from '@/lib/pagination'

export type AttachmentKind = 'image' | 'video' | 'file' | 'link'

/** File hoặc link đính kèm. File mở qua `attachmentUrl`, `url` chỉ có ở link. */
export interface AnnouncementAttachment {
  id: string
  kind: AttachmentKind
  name: string
  url: string | null
  mimeType: string | null
  sizeBytes: number | null
  width: number | null
  height: number | null
}

export interface AttachmentLink {
  url: string
  /** Trống = hiện chính link. */
  name: string
}

/** Thông báo quan trọng gửi cho mình (BE: AnnouncementsService.mine). `acknowledgedAt` null = chưa nhận, chưa chấm công được. */
export interface MyAnnouncement {
  id: string
  title: string
  content: string
  sender: string | null
  createdAt: string
  /** Lần cuối admin sửa tiêu đề / nội dung, null = chưa sửa. */
  editedAt: string | null
  acknowledgedAt: string | null
  attachments: AnnouncementAttachment[]
}

/** Một thông báo đã gửi, màn của admin. */
export interface SentAnnouncement {
  id: string
  title: string
  content: string
  roles: UserRole[]
  sender: string | null
  createdAt: string
  /** Lần cuối admin sửa tiêu đề / nội dung, null = chưa sửa. */
  editedAt: string | null
  recipients: number
  acknowledged: number
  attachments: AnnouncementAttachment[]
}

export type SentAnnouncementPage = Paginated<SentAnnouncement>

export interface AnnouncementRecipient {
  id: string
  name: string
  role: UserRole
  department: string | null
  acknowledgedAt: string | null
}

export interface AnnouncementInput {
  title: string
  content: string
  roles: UserRole[]
  /** File đã tải lên, theo thứ tự hiện. */
  attachmentIds: string[]
  links: AttachmentLink[]
}

export interface AnnouncementEditInput extends AnnouncementInput {
  /** Người đã nhận cũng phải xem và bấm Đã nhận lại. */
  requireAck: boolean
}

/** Khớp giới hạn ở BE (create announcement DTO). */
export const MAX_TITLE_LENGTH = 150
export const MAX_CONTENT_LENGTH = 5000
export const MAX_LINK_NAME_LENGTH = 150
