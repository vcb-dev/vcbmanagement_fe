import { formatMonth } from '@/lib/format'
import { displayName } from '@/lib/user-display'
import { cellRef, downloadXlsx, type XlsxCell, type XlsxFont, type XlsxSheet, type XlsxStyle } from '@/lib/xlsx'
import {
  STATUS_LABEL,
  formatWorkdays,
  type ConfirmationStatus,
  type FullTimeTimesheetReport,
  type FullTimeTimesheetRow,
} from './monthly-timesheets.types'

// ─── Kiểu ô ──────────────────────────────────────────────────────────────────
// Times New Roman 14, dòng cao, cột rộng để đọc thoải mái trên màn hình (người dùng chọn, 23/12/2026). Bảng màu gọn:
// tiêu đề xám, nhóm Quản lý nhập xanh nhạt như trên màn hình, dòng xen kẽ nền xám rất nhạt cho dễ dò theo hàng ngang,
// trạng thái xác nhận tô như nhãn trên màn hình.

const FONT: XlsxFont = { name: 'Times New Roman', size: 14 }

const INK = '0F172A'
const MUTED = '64748B'
const HEAD_FILL = 'E2E8F0'
const MANUAL_FILL = 'DBEAFE'
const BAND_FILL = 'F8FAFC'
/** Số 0 hiện "–" để bảng đỡ rối; ô vẫn là số nên cộng, lọc được. */
const NUMBER_FORMAT = 'General;-General;"–"'

const STATUS_STYLE: Record<ConfirmationStatus, { color: string; fill: string }> = {
  confirmed: { color: '047857', fill: 'D1FAE5' },
  pending: { color: 'B45309', fill: 'FEF3C7' },
  disputed: { color: 'B91C1C', fill: 'FEE2E2' },
}

const HEAD: XlsxStyle = { bold: true, color: INK, fill: HEAD_FILL, border: true, align: 'center', vAlign: 'center', wrap: true }
const MANUAL_HEAD: XlsxStyle = { ...HEAD, fill: MANUAL_FILL }

/** Kiểu ô thân bảng; `band` = dòng chẵn tô nền nhạt. */
const body = (band: boolean, extra: XlsxStyle = {}): XlsxStyle => ({
  border: true,
  vAlign: 'center',
  color: INK,
  ...(band ? { fill: BAND_FILL } : {}),
  ...extra,
})
const numberCell = (value: number, band: boolean, extra: XlsxStyle = {}): XlsxCell => ({
  value,
  style: body(band, { align: 'center', numFmt: NUMBER_FORMAT, ...extra }),
})
/** Chữ căn trái, lùi vào một bậc cho khỏi sát đường kẻ. */
const textCell = (value: string, band: boolean, extra: XlsxStyle = {}): XlsxCell => ({
  value,
  style: body(band, { align: 'left', indent: 1, ...extra }),
})

type Column = {
  head: string
  width: number
  /** Nhóm của hàng tiêu đề trên; không có thì ô tiêu đề gộp hai hàng. */
  group?: 'auto' | 'manual'
  cell: (row: FullTimeTimesheetRow, index: number, band: boolean) => XlsxCell
}

/** "2026-12-22T08:15:00Z" → "22/12/2026 15:15" (giờ Việt Nam). */
function dateTimeText(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`
}

/**
 * Cột: nhận diện (STT, họ tên, bộ phận), hai số chính đặt cạnh nhau (công chuẩn, tổng công), rồi chi tiết Tự động và
 * Quản lý nhập như trên màn hình, phép năm còn lại, xác nhận; email để cuối vì dài và ít khi cần.
 */
function columnsOf(report: FullTimeTimesheetReport): Column[] {
  return [
    { head: 'STT', width: 7, cell: (_, i, band) => numberCell(i + 1, band, { color: MUTED }) },
    {
      head: 'Họ và tên',
      width: 34,
      cell: (r, _, band) =>
        r.user.isActive
          ? textCell(displayName(r.user), band, { bold: true })
          : textCell(`${displayName(r.user)} (đã khoá)`, band, { bold: true, color: MUTED }),
    },
    { head: 'Bộ phận', width: 22, cell: (r, _, band) => textCell(r.department?.name ?? 'Chưa gán bộ phận', band) },
    { head: 'Công\nchuẩn', width: 11, cell: (r, _, band) => numberCell(r.standardWorkdays ?? report.standardWorkdays, band) },
    { head: 'Tổng\ncông', width: 11, cell: (r, _, band) => numberCell(r.totalWorkdays, band, { bold: true }) },
    { head: 'Công\nmáy', width: 11, group: 'auto', cell: (r, _, band) => numberCell(r.machineWorkdays, band) },
    { head: 'Thiếu in/out\n(lần)', width: 16, group: 'auto', cell: (r, _, band) => numberCell(r.missingPunchCount, band) },
    { head: 'Đi muộn\n(lần)', width: 12, group: 'auto', cell: (r, _, band) => numberCell(r.lateCount, band) },
    { head: 'Đi muộn\n(phút)', width: 12, group: 'auto', cell: (r, _, band) => numberCell(r.lateMinutes, band) },
    { head: 'CN bù\ncông chuẩn', width: 15, group: 'auto', cell: (r, _, band) => numberCell(r.sundayAddedWorkdays ?? 0, band) },
    { head: 'Tăng ca CN\n(công)', width: 15, group: 'auto', cell: (r, _, band) => numberCell(r.sundayOvertimeWorkdays, band) },
    { head: 'Online\n80%', width: 11, group: 'manual', cell: (r, _, band) => numberCell(r.offsiteWorkdays, band) },
    { head: 'Ngày\nlễ', width: 10, group: 'manual', cell: (r, _, band) => numberCell(r.holidayWorkdays, band) },
    { head: 'Xin\nphép', width: 10, group: 'manual', cell: (r, _, band) => numberCell(r.excusedWorkdays, band) },
    { head: 'Phép', width: 10, group: 'manual', cell: (r, _, band) => numberCell(r.leaveWorkdays, band) },
    { head: 'Tăng ca\n(giờ)', width: 12, group: 'manual', cell: (r, _, band) => numberCell(r.overtimeWorkdays, band) },
    {
      head: 'Phép năm\ncòn lại',
      width: 13,
      cell: (r, _, band) =>
        !r.leave
          ? textCell('Chưa có', band, { align: 'center', color: MUTED })
          : r.leave.remainingDays < 0
            ? numberCell(r.leave.remainingDays, band, { bold: true, color: 'B91C1C' })
            : numberCell(r.leave.remainingDays, band),
    },
    {
      head: 'Xác nhận',
      width: 18,
      cell: (r) => {
        const { color, fill } = STATUS_STYLE[r.confirmationStatus]
        return { value: STATUS_LABEL[r.confirmationStatus], style: { border: true, vAlign: 'center', align: 'center', bold: true, color, fill } }
      },
    },
    {
      head: 'Lúc xác nhận',
      width: 20,
      cell: (r, _, band) => textCell(r.confirmedAt ? dateTimeText(r.confirmedAt) : '', band, { align: 'center', color: MUTED }),
    },
    { head: 'Email', width: 40, cell: (r, _, band) => textCell(r.user.email, band, { color: MUTED }) },
  ]
}

const collator = new Intl.Collator('vi')
/** Tên gọi (chữ cuối của họ tên): bảng công xếp theo tên rồi mới tới họ, như cách xếp quen thuộc của người Việt. */
const givenName = (fullName: string) => fullName.trim().split(/\s+/).at(-1) ?? ''

/** Theo bộ phận (người chưa gán bộ phận xuống cuối), trong bộ phận theo tên rồi họ, để đối chiếu theo từng bộ phận. */
function byDepartment(rows: FullTimeTimesheetRow[]): FullTimeTimesheetRow[] {
  return [...rows].sort((a, b) => {
    const nameA = displayName(a.user)
    const nameB = displayName(b.user)
    return (
      Number(!a.department) - Number(!b.department) ||
      collator.compare(a.department?.name ?? '', b.department?.name ?? '') ||
      collator.compare(givenName(nameA), givenName(nameB)) ||
      collator.compare(nameA, nameB)
    )
  })
}

/**
 * Trang tính chốt công: tiêu đề, công chuẩn, thời điểm xuất và bộ lọc; tiêu đề cột hai hàng (Tự động, Quản lý nhập) như
 * trên màn hình; mỗi nhân sự một dòng, xếp theo bộ phận; chú thích cách tính ở cuối. Đóng băng tiêu đề và cột họ tên,
 * có bộ lọc trên hàng tiêu đề, ẩn lưới ô, khi in lặp lại hàng tiêu đề ở mỗi trang.
 */
export function buildMonthlySheet(
  report: FullTimeTimesheetReport,
  rows: FullTimeTimesheetRow[],
  filters: string[] = [],
  now = new Date(),
): XlsxSheet {
  const columns = columnsOf(report)
  const last = columns.length - 1
  const [year, month] = report.month.split('-')
  const sorted = byDepartment(rows)

  const info: XlsxStyle = { color: MUTED, vAlign: 'center', align: 'left', indent: 1 }
  const strong: XlsxStyle = { color: INK, bold: true, vAlign: 'center', align: 'left', indent: 1 }
  const standard =
    report.salesStandardWorkdays !== undefined && report.salesStandardWorkdays !== report.standardWorkdays
      ? `${formatWorkdays(report.standardWorkdays)} công · Kinh doanh ${formatWorkdays(report.salesStandardWorkdays)} công (số ngày − 4 − ngày lễ chính)`
      : `${formatWorkdays(report.standardWorkdays)} công`

  const sheetRows: (XlsxCell | null)[][] = [
    [{ value: `BẢNG CHỐT CÔNG ${formatMonth(report.month).toUpperCase()}`, style: { bold: true, size: 20, color: INK, vAlign: 'center' } }],
    [{ value: 'Công chuẩn', style: info }, null, { value: standard, style: strong }],
    [
      { value: 'Tình trạng', style: info },
      null,
      { value: report.monthEnded ? 'Tháng đã kết thúc' : 'Tháng đang chạy, số liệu tự động tính tới lúc xuất file', style: strong },
    ],
    [
      { value: 'Nhân sự', style: info },
      null,
      { value: `${rows.length} người${filters.length ? ` · Bộ lọc: ${filters.join(', ')}` : ' (tất cả)'}`, style: strong },
    ],
    [{ value: 'Xuất lúc', style: info }, null, { value: dateTimeText(now.toISOString()), style: strong }],
    [],
  ]
  // Nhãn (A:B) và giá trị (C:hết bảng) của các dòng thông tin.
  const merges = [`A1:${cellRef(0, last)}`]
  for (let r = 1; r <= 4; r++) merges.push(`A${r + 1}:B${r + 1}`, `C${r + 1}:${cellRef(r, last)}`)

  // Hai hàng tiêu đề: cột có nhóm thì hàng trên là tên nhóm (gộp ngang), cột không nhóm thì gộp dọc hai hàng.
  const HEAD_ROW = sheetRows.length // 0-based: hàng tiêu đề trên
  const headTop: XlsxCell[] = []
  const headBottom: XlsxCell[] = []
  columns.forEach((col, i) => {
    const style = col.group === 'manual' ? MANUAL_HEAD : HEAD
    if (!col.group) {
      headTop.push({ value: col.head, style })
      headBottom.push({ value: null, style })
      merges.push(`${cellRef(HEAD_ROW, i)}:${cellRef(HEAD_ROW + 1, i)}`)
      return
    }
    const first = columns.findIndex((c) => c.group === col.group)
    const end = columns.findLastIndex((c) => c.group === col.group)
    headTop.push({ value: i === first ? (col.group === 'auto' ? 'TỰ ĐỘNG' : 'QUẢN LÝ NHẬP') : null, style })
    headBottom.push({ value: col.head, style })
    if (i === first) merges.push(`${cellRef(HEAD_ROW, first)}:${cellRef(HEAD_ROW, end)}`)
  })
  sheetRows.push(headTop, headBottom)

  sorted.forEach((row, index) => sheetRows.push(columns.map((col) => col.cell(row, index, index % 2 === 1))))
  const lastDataRow = sheetRows.length - 1

  const NOTE_ROW = sheetRows.length + 1
  sheetRows.push(
    [],
    [
      {
        value:
          'Ghi chú: Tổng công = Công máy + CN bù công chuẩn + Online 80% + Ngày lễ + Phép. Xin phép, tăng ca (giờ) và Tăng ca CN không ' +
          'cộng vào tổng công. Kinh doanh được 0,25 công mỗi ca Chủ nhật: bù cho đủ công chuẩn trước, dư mới là Tăng ca CN. Online 80% tự cộng theo đơn đã duyệt, Ngày lễ tự cộng 1 công mỗi ngày lễ chính; quản lý sửa được. ' +
          'Đi muộn (phút) đã trừ phần được miễn nhờ đơn xin đi muộn (60 phút có phép mỗi tháng). Dấu "–" là 0.',
        style: { color: MUTED, wrap: true, vAlign: 'top', align: 'left', indent: 1 },
      },
    ],
  )
  merges.push(`${cellRef(NOTE_ROW, 0)}:${cellRef(NOTE_ROW, last)}`)

  return {
    name: `Chốt công T${Number(month)}-${year}`,
    rows: sheetRows,
    columns: columns.map((c) => c.width),
    // Dòng 28pt cho chữ 14pt có khoảng thở; hàng tiêu đề dưới đủ hai dòng chữ và chừa chỗ nút lọc.
    defaultRowHeight: 28,
    rowHeights: {
      1: 42,
      2: 24,
      3: 24,
      4: 24,
      5: 24,
      [HEAD_ROW]: 14,
      [HEAD_ROW + 1]: 30,
      [HEAD_ROW + 2]: 58,
      [NOTE_ROW]: 14,
      [NOTE_ROW + 1]: 76,
    },
    merges,
    freeze: { rows: HEAD_ROW + 2, columns: 2 },
    autoFilter: `${cellRef(HEAD_ROW + 1, 0)}:${cellRef(Math.max(lastDataRow, HEAD_ROW + 1), last)}`,
    gridLines: false,
    printTitleRows: [HEAD_ROW + 1, HEAD_ROW + 2],
  }
}

/** Tải file Excel chốt công của các nhân sự đang hiện (theo bộ lọc), tên file `chot-cong-2026-12.xlsx`. */
export function downloadMonthlyExcel(report: FullTimeTimesheetReport, rows: FullTimeTimesheetRow[], filters: string[] = []) {
  downloadXlsx(`chot-cong-${report.month}.xlsx`, [buildMonthlySheet(report, rows, filters)], { font: FONT })
}
