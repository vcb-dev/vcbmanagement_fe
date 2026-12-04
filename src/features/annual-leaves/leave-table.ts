import type { AnnualLeaveRow } from './annual-leaves.types'

/** Có tháng nào được tính phép trong năm không. Chưa đóng BHXH (hoặc đóng sau năm) thì chưa có phép. */
export function hasLeaveThisYear(row: Pick<AnnualLeaveRow, 'startMonth'>): boolean {
  return row.startMonth <= 12
}
