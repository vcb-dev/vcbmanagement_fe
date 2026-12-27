import { API_BASE_URL } from '@/lib/api-client'
import type { AttachmentKind, AttachmentLink } from './announcements.types'

/** Khớp giới hạn ở BE (announcements/utils/attachment.ts). */
export const MAX_FILES = 10
export const MAX_LINKS = 10
export type FileKind = Exclude<AttachmentKind, 'link'>
const TYPES: { kind: FileKind; ext: RegExp; maxMb: number }[] = [
  { kind: 'image', ext: /\.(jpe?g|png|webp|gif)$/i, maxMb: 10 },
  { kind: 'video', ext: /\.(mp4|m4v|mov|webm)$/i, maxMb: 100 },
  { kind: 'file', ext: /\.(pdf|docx?|xlsx?|pptx?)$/i, maxMb: 25 },
]
/** Ảnh ghi theo mimetype để iPhone tự đổi ảnh HEIC sang JPEG lúc chọn. */
export const MEDIA_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm'
export const FILE_ACCEPT = `${MEDIA_ACCEPT},.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx`

export const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')
/** Đang kéo ảnh / video từ máy vào. Trình duyệt không cho biết loại trước khi thả thì coi như có. */
export const hasMedia = (e: DragEvent) => {
  const types = Array.from(e.dataTransfer?.items ?? []).map((i) => i.type)
  return hasFiles(e) && (types.every((t) => !t) || types.some((t) => /^(image|video)\//.test(t)))
}

/** Loại file theo đuôi, hoặc câu báo lỗi. BE kiểm tra lại theo nội dung file. */
export function checkFile(file: File): { kind: FileKind } | { error: string } {
  const type = TYPES.find((t) => t.ext.test(file.name))
  if (!type) return { error: `Không đính kèm được "${file.name}". Chỉ nhận ảnh, video MP4 / MOV / WebM, PDF, Word, Excel, PowerPoint` }
  if (!file.size) return { error: `"${file.name}" bị trống` }
  if (file.size > type.maxMb * 1024 * 1024) return { error: `"${file.name}" lớn hơn ${type.maxMb}MB` }
  return { kind: type.kind }
}

/**
 * Địa chỉ mở file đính kèm (BE chuyển hướng sang link có hạn). `download`: tải về máy, dùng cho Word, Excel, PowerPoint vì trình
 * duyệt không mở xem được.
 */
export const attachmentUrl = (announcementId: string, id: string, download = false) =>
  `${API_BASE_URL}/announcements/${announcementId}/attachments/${id}${download ? '?download=1' : ''}`

/** Dòng nhập link trong form. */
export interface LinkRow extends AttachmentLink {
  key: number
}

/** Địa chỉ đầy đủ của link vừa gõ (thiếu https:// thì tự thêm), null = không phải link. */
export function normalizeUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw || /\s/.test(raw)) return null
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`)
    const ok = /^https?:$/.test(url.protocol) && url.hostname.includes('.') && !url.username && url.href.length <= 2000
    return ok ? url.href : null
  } catch {
    return null
  }
}

/** Dòng bỏ trống cả hai ô thì coi như không có. */
const filled = (row: AttachmentLink) => !!row.url.trim() || !!row.name.trim()
export const isBadLink = (row: AttachmentLink) => filled(row) && !normalizeUrl(row.url)
export const toLinks = (rows: AttachmentLink[]): AttachmentLink[] =>
  rows.filter(filled).map((r) => ({ url: normalizeUrl(r.url) ?? r.url.trim(), name: r.name.trim() }))

/** Ảnh chụp màn hình dán vào đều tên "image.png": đặt lại theo giờ dán cho dễ phân biệt. Chưa có đuôi file. */
export const pastedName = (index: number) =>
  `Ảnh dán ${new Date().toLocaleTimeString('vi-VN', { hour12: false }).replace(/:/g, '-')}${index ? `-${index + 1}` : ''}`

/**
 * File trong clipboard, rỗng nếu đây là dán chữ. Excel, Word dán kèm cả ảnh chụp vùng chọn nên có chữ thì ưu tiên chữ; riêng file
 * copy từ Finder có kèm chữ là tên của chính nó.
 */
export function pastedFiles(data: DataTransfer | null): File[] {
  const files = Array.from(data?.files ?? [])
  const text = data?.getData('text/plain').trim() ?? ''
  if (!files.length || (text && !text.split(/\r?\n/).every((line) => files.some((f) => line.endsWith(f.name))))) return []
  return files.map((f, i) => {
    const generic = f.name.match(/^image(\.\w+)$/i)
    return generic ? new File([f], `${pastedName(i)}${generic[1]}`, { type: f.type }) : f
  })
}
