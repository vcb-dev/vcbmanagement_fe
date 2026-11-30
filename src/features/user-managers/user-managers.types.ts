export type ManagerSource = 'hrm' | 'manual'
export type ManagerVia = 'team_leader' | 'direct_manager'

export const MANAGER_VIA_LABEL: Record<ManagerVia, string> = {
  team_leader: 'Trưởng nhóm phụ trách',
  direct_manager: 'Quản lý trực tiếp',
}

/** Người quản lý của một nhân sự. Nhân sự không có dòng nào là chưa đọc từ HRM lần nào. */
export interface UserManagerLink {
  userId: string
  /** null = chưa có người quản lý: cảnh báo chưa chấm công gửi HR + admin. */
  manager: { id: string; fullName: string | null; email: string; isActive: boolean } | null
  source: ManagerSource
  /** Theo HRM lấy từ đâu; null khi đặt tay hoặc chưa tìm được. */
  via: ManagerVia | null
  /** Vì sao chưa tìm được / vì sao không lấy trưởng nhóm. */
  note: string | null
  syncedAt: string | null
  updatedAt: string
}

export interface ManagerSyncStatus {
  running: boolean
  trigger: 'manual' | 'daily' | null
  startedAt: string | null
  finishedAt: string | null
  total: number
  done: number
  changed: number
  failed: number
  error: string | null
  hrmEnabled: boolean
}

export interface UserManagerInput {
  source: ManagerSource
  /** Chỉ dùng khi đặt tay. null = không có người quản lý. */
  managerId?: string | null
}
