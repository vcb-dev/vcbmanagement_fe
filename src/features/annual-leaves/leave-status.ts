import type { LeaveStatus } from './annual-leaves.types'

export function leaveStatus(entitledDays: number, usedDays: number): LeaveStatus {
  const rem = entitledDays - usedDays
  if (rem < 0) return 'over'
  if (rem === 0) return 'zero'
  if (rem <= 2) return 'low'
  if (usedDays === 0) return 'none'
  return 'ok'
}

/** Phép có đến nay: số tháng đã tích, không vượt phép cả năm (cùng luật với server). */
export function accruedLeaveDays(entitledDays: number, accruedMonths: number): number {
  return Math.min(entitledDays, accruedMonths)
}

/**
 * Số tháng đã tích phép của `year` tới tháng hiện tại, tính từ `startMonth` (cùng luật với server):
 * năm đã qua tính đủ 12 tháng, năm chưa tới là 0.
 */
export function accruedLeaveMonths(year: number, startMonth: number, currentYear: number, currentMonth: number): number {
  const last = year < currentYear ? 12 : year > currentYear ? 0 : currentMonth
  return Math.max(0, last - startMonth + 1)
}

export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  over: 'Vượt phép',
  zero: 'Hết phép',
  low: 'Sắp hết',
  none: 'Chưa nghỉ',
  ok: 'Còn phép',
}

export function formatDays(n: number): string {
  return n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })
}
