/**
 * Ghi file Excel (.xlsx) ngay trên trình duyệt, không cần thư viện ngoài: một file .xlsx là vài file XML nén zip (ở đây
 * zip không nén, Excel / Google Sheets / Numbers đều mở được). Đủ cho bảng xuất số liệu: chữ đậm, cỡ chữ, màu chữ, màu
 * nền, viền mảnh, căn lề, xuống dòng, định dạng số, gộp ô, đóng băng dòng / cột đầu, bộ lọc, độ rộng cột, chiều cao dòng,
 * ẩn lưới, lặp hàng tiêu đề khi in.
 *
 * Phông chọn cho cả file (`XlsxOptions.font`), mặc định Arial 10: máy Mac không cài Office không có Calibri, Numbers /
 * Xem nhanh sẽ thay bằng phông khác. Độ rộng cột tính theo ký tự của phông này nên phông to thì cột tự rộng theo.
 *
 * Chữ luôn ghi là chữ (không bao giờ thành công thức), nên tên do người dùng nhập bắt đầu bằng "=" vẫn an toàn.
 */

export interface XlsxStyle {
  bold?: boolean
  italic?: boolean
  /** Cỡ chữ (pt), mặc định 11. */
  size?: number
  /** Màu chữ "RRGGBB". */
  color?: string
  /** Màu nền "RRGGBB". */
  fill?: string
  /** Viền mảnh bốn cạnh. */
  border?: boolean
  align?: 'left' | 'center' | 'right'
  vAlign?: 'top' | 'center' | 'bottom'
  wrap?: boolean
  /** Lùi chữ vào so với mép ô (mỗi bậc khoảng 3 ký tự), cần `align` là left hoặc right. */
  indent?: number
  /** Định dạng số của Excel, vd `General;-General;"–"` (số 0 hiện "–"). */
  numFmt?: string
}

export type XlsxValue = string | number | null | undefined
export interface XlsxCell {
  value: XlsxValue
  style?: XlsxStyle
}

export interface XlsxSheet {
  /** Tên trang tính, tối đa 31 ký tự, không có : \ / ? * [ ]. */
  name: string
  /** Các dòng từ A1; ô là giá trị trần hoặc `{ value, style }`. */
  rows: (XlsxValue | XlsxCell)[][]
  /** Độ rộng từng cột (số ký tự). */
  columns?: number[]
  /** Chiều cao dòng (pt), khoá là số dòng tính từ 1. */
  rowHeights?: Record<number, number>
  /** Chiều cao mặc định của mọi dòng (pt). */
  defaultRowHeight?: number
  /** `false` = ẩn lưới ô của Excel, chỉ còn viền của bảng. */
  gridLines?: boolean
  /** Hàng tiêu đề lặp lại ở đầu mỗi trang khi in, [từ, đến] tính từ 1. */
  printTitleRows?: [number, number]
  /** Vùng gộp ô, vd "A1:S1". */
  merges?: string[]
  /** Đóng băng `rows` dòng đầu và `columns` cột đầu. */
  freeze?: { rows: number; columns: number }
  /** Vùng bộ lọc (gồm dòng tiêu đề), vd "A6:S40". */
  autoFilter?: string
}

/** 0 → "A", 25 → "Z", 26 → "AA". */
export function columnName(index: number): string {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}

/** Ô (dòng, cột tính từ 0) → "B3". */
export const cellRef = (row: number, column: number) => `${columnName(column)}${row + 1}`

// Ký tự điều khiển không hợp lệ trong XML 1.0 (trừ tab, xuống dòng).
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g
const escapeXml = (text: string) =>
  text.replace(INVALID_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
const BORDER_COLOR = 'FFCBD5E1'

export interface XlsxFont {
  name: string
  /** Cỡ chữ mặc định (pt). */
  size: number
}

export interface XlsxOptions {
  /** Phông và cỡ chữ của cả file (kiểu Normal), mặc định Arial 10. */
  font?: XlsxFont
}

const DEFAULT_FONT: XlsxFont = { name: 'Arial', size: 10 }

/** Gom các kiểu ô khác nhau thành bảng font / nền / viền / định dạng ô của styles.xml. */
class StyleBook {
  private fonts: string[]
  private numFmts: string[] = []
  private fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']
  private borders = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    `<border>${['left', 'right', 'top', 'bottom'].map((s) => `<${s} style="thin"><color rgb="${BORDER_COLOR}"/></${s}>`).join('')}<diagonal/></border>`,
  ]
  private xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']
  private xfIndex = new Map<string, number>()

  private font: XlsxFont

  constructor(font: XlsxFont = DEFAULT_FONT) {
    this.font = font
    this.fonts = [`<font><sz val="${font.size}"/><name val="${escapeXml(font.name)}"/></font>`]
  }

  private indexOf(list: string[], xml: string): number {
    const i = list.indexOf(xml)
    if (i >= 0) return i
    list.push(xml)
    return list.length - 1
  }

  /** Số thứ tự kiểu ô (thuộc tính `s` của ô); 0 là kiểu mặc định. */
  id(style: XlsxStyle | undefined): number {
    if (!style) return 0
    const key = JSON.stringify(style)
    const known = this.xfIndex.get(key)
    if (known !== undefined) return known

    const font =
      `<font>${style.bold ? '<b/>' : ''}${style.italic ? '<i/>' : ''}<sz val="${style.size ?? this.font.size}"/>` +
      `${style.color ? `<color rgb="FF${style.color.toUpperCase()}"/>` : ''}<name val="${escapeXml(this.font.name)}"/></font>`
    const fontId = this.indexOf(this.fonts, font)
    const fillId = style.fill
      ? this.indexOf(
          this.fills,
          `<fill><patternFill patternType="solid"><fgColor rgb="FF${style.fill.toUpperCase()}"/><bgColor indexed="64"/></patternFill></fill>`,
        )
      : 0
    const borderId = style.border ? 1 : 0
    // Định dạng số tự đặt bắt đầu từ 164 (dưới đó là định dạng có sẵn của Excel).
    const numFmtId = style.numFmt ? 164 + this.indexOf(this.numFmts, style.numFmt) : 0
    const alignment =
      style.align || style.vAlign || style.wrap
        ? `<alignment${style.align ? ` horizontal="${style.align}"` : ''}${style.vAlign ? ` vertical="${style.vAlign}"` : ''}${style.wrap ? ' wrapText="1"' : ''}${style.indent ? ` indent="${style.indent}"` : ''}/>`
        : ''
    const xf =
      `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0"` +
      `${numFmtId ? ' applyNumberFormat="1"' : ''}${fontId ? ' applyFont="1"' : ''}${fillId ? ' applyFill="1"' : ''}${borderId ? ' applyBorder="1"' : ''}` +
      (alignment ? ` applyAlignment="1">${alignment}</xf>` : '/>')
    const id = this.indexOf(this.xfs, xf)
    this.xfIndex.set(key, id)
    return id
  }

  xml(): string {
    const list = (tag: string, items: string[]) => `<${tag} count="${items.length}">${items.join('')}</${tag}>`
    return (
      `${XML_HEAD}<styleSheet xmlns="${NS_MAIN}">` +
      (this.numFmts.length
        ? list(
            'numFmts',
            this.numFmts.map((code, i) => `<numFmt numFmtId="${164 + i}" formatCode="${escapeXml(code)}"/>`),
          )
        : '') +
      list('fonts', this.fonts) +
      list('fills', this.fills) +
      list('borders', this.borders) +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      list('cellXfs', this.xfs) +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
    )
  }
}

function sheetXml(sheet: XlsxSheet, styles: StyleBook): string {
  // Khi in: vừa một trang theo chiều ngang (fitToWidth ở pageSetup), dài bao nhiêu trang tuỳ số dòng.
  const parts: string[] = [
    `${XML_HEAD}<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`,
  ]

  const { rows: frozenRows = 0, columns: frozenColumns = 0 } = sheet.freeze ?? {}
  let pane = ''
  if (frozenRows || frozenColumns) {
    const topLeft = cellRef(frozenRows, frozenColumns)
    const active = frozenRows && frozenColumns ? 'bottomRight' : frozenRows ? 'bottomLeft' : 'topRight'
    pane =
      `<pane${frozenColumns ? ` xSplit="${frozenColumns}"` : ''}${frozenRows ? ` ySplit="${frozenRows}"` : ''} topLeftCell="${topLeft}" activePane="${active}" state="frozen"/>` +
      `<selection pane="${active}" activeCell="${topLeft}" sqref="${topLeft}"/>`
  }
  parts.push(
    `<sheetViews><sheetView${sheet.gridLines === false ? ' showGridLines="0"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews>`,
  )
  parts.push(
    sheet.defaultRowHeight
      ? `<sheetFormatPr defaultRowHeight="${sheet.defaultRowHeight}" customHeight="1"/>`
      : '<sheetFormatPr defaultRowHeight="15"/>',
  )
  if (sheet.columns?.length) {
    parts.push(
      `<cols>${sheet.columns.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>`,
    )
  }

  parts.push('<sheetData>')
  sheet.rows.forEach((cells, r) => {
    // Ghi chiều cao trên từng dòng: Numbers / Xem nhanh bỏ qua chiều cao mặc định của trang tính.
    const height = sheet.rowHeights?.[r + 1] ?? sheet.defaultRowHeight
    parts.push(`<row r="${r + 1}"${height ? ` ht="${height}" customHeight="1"` : ''}>`)
    cells.forEach((cell, c) => {
      const { value, style } = cell !== null && typeof cell === 'object' ? cell : { value: cell, style: undefined }
      const s = styles.id(style)
      const ref = cellRef(r, c)
      const attr = `r="${ref}"${s ? ` s="${s}"` : ''}`
      if (typeof value === 'number' && Number.isFinite(value)) {
        parts.push(`<c ${attr}><v>${value}</v></c>`)
      } else if (typeof value === 'string' && value !== '') {
        const text = escapeXml(value)
        const space = /^\s|\s$|\n/.test(value) ? ' xml:space="preserve"' : ''
        parts.push(`<c ${attr} t="inlineStr"><is><t${space}>${text}</t></is></c>`)
      } else if (s) {
        parts.push(`<c ${attr}/>`)
      }
    })
    parts.push('</row>')
  })
  parts.push('</sheetData>')

  if (sheet.autoFilter) parts.push(`<autoFilter ref="${sheet.autoFilter}"/>`)
  if (sheet.merges?.length) {
    parts.push(`<mergeCells count="${sheet.merges.length}">${sheet.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`)
  }
  parts.push('<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>')
  parts.push('<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>')
  parts.push('</worksheet>')
  return parts.join('')
}

/** "$A$6:$S$40" cho tên vùng ẩn của bộ lọc. */
const absoluteRange = (range: string) => range.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')

function workbookFiles(sheets: XlsxSheet[], options: XlsxOptions): [string, string][] {
  const styles = new StyleBook(options.font)
  const sheetFiles = sheets.map((sheet, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet, styles)])
  const quoted = (name: string) => `'${name.replaceAll("'", "''")}'`
  // Tên vùng ẩn của bộ lọc và hàng tiêu đề lặp lại khi in.
  const filters = sheets
    .map((sheet, i) => {
      const filter = sheet.autoFilter
        ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${escapeXml(`${quoted(sheet.name)}!${absoluteRange(sheet.autoFilter)}`)}</definedName>`
        : ''
      const titles = sheet.printTitleRows
        ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${escapeXml(`${quoted(sheet.name)}!$${sheet.printTitleRows[0]}:$${sheet.printTitleRows[1]}`)}</definedName>`
        : ''
      return filter + titles
    })
    .join('')

  return [
    [
      '[Content_Types].xml',
      `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets
          .map(
            (_, i) =>
              `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
          )
          .join('') +
        '</Types>',
    ],
    [
      '_rels/.rels',
      `${XML_HEAD}<Relationships xmlns="${NS_PKG_REL}">` +
        `<Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/>` +
        '</Relationships>',
    ],
    [
      'xl/workbook.xml',
      `${XML_HEAD}<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><sheets>` +
        sheets.map((sheet, i) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
        `</sheets>${filters ? `<definedNames>${filters}</definedNames>` : ''}</workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `${XML_HEAD}<Relationships xmlns="${NS_PKG_REL}">` +
        sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
        `<Relationship Id="rId${sheets.length + 1}" Type="${NS_REL}/styles" Target="styles.xml"/>` +
        '</Relationships>',
    ],
    ['xl/styles.xml', styles.xml()],
    ...sheetFiles,
  ]
}

// ─── Zip không nén (STORE) ────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function zip(files: [string, string][], when = new Date()): Uint8Array {
  const encoder = new TextEncoder()
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | Math.floor(when.getSeconds() / 2)
  const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0

  for (const [name, text] of files) {
    const nameBytes = encoder.encode(name)
    const data = encoder.encode(text)
    const crc = crc32(data)

    const local = new Uint8Array(30 + nameBytes.length + data.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true) // phiên bản cần để giải nén
    lv.setUint16(6, 0x0800, true) // tên file UTF-8
    lv.setUint16(8, 0, true) // không nén
    lv.setUint16(10, time, true)
    lv.setUint16(12, date, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, data.length, true)
    lv.setUint32(22, data.length, true)
    lv.setUint16(26, nameBytes.length, true)
    lv.setUint16(28, 0, true)
    local.set(nameBytes, 30)
    local.set(data, 30 + nameBytes.length)

    const central = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(central.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(8, 0x0800, true)
    cv.setUint16(10, 0, true)
    cv.setUint16(12, time, true)
    cv.setUint16(14, date, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, data.length, true)
    cv.setUint32(24, data.length, true)
    cv.setUint16(28, nameBytes.length, true)
    cv.setUint32(42, offset, true)
    central.set(nameBytes, 46)

    locals.push(local)
    centrals.push(central)
    offset += local.length
  }

  const centralSize = centrals.reduce((n, c) => n + c.length, 0)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, files.length, true)
  ev.setUint16(10, files.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, offset, true)

  const out = new Uint8Array(offset + centralSize + end.length)
  let at = 0
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, at)
    at += part.length
  }
  return out
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Các trang tính → nội dung file .xlsx. */
export function xlsxBytes(sheets: XlsxSheet[], options: XlsxOptions = {}): Uint8Array {
  return zip(workbookFiles(sheets, options))
}

/** Tải file .xlsx về máy. */
export function downloadXlsx(filename: string, sheets: XlsxSheet[], options: XlsxOptions = {}) {
  const blob = new Blob([xlsxBytes(sheets, options) as BlobPart], { type: XLSX_MIME })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  // Thu hồi ngay có thể làm trình duyệt huỷ lượt tải vừa bắt đầu.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
