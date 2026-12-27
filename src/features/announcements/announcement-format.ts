import type { JSONContent } from '@tiptap/react'

/**
 * Định dạng của nội dung thông báo. Lưu trong cột `content` dưới dạng chữ thuần với vài ký hiệu, mỗi đoạn một dòng:
 * `**đậm**`, `*nghiêng*`, `__gạch chân__`, `- gạch đầu dòng`, `1. đánh số`, thụt 2 dấu cách cho mỗi cấp con. Ký tự `*`, `_`, `\` gõ
 * thật thì có `\` đứng trước. Ảnh / video đặt giữa nội dung là một dòng riêng `[[media:<id file đính kèm>]]`. Không lưu HTML, và chỉ vẽ ra bằng React, nên nội dung không chèn được mã.
 * BE bỏ các ký hiệu này khi làm thông báo đẩy (announcement-notice.ts), đổi ký hiệu ở đây thì đổi cả bên đó.
 */

const MARKS = ['bold', 'italic', 'underline'] as const
type Mark = (typeof MARKS)[number]
const TOKEN: Record<Mark, string> = { bold: '**', italic: '*', underline: '__' }
const MARK_OF: Record<string, Mark> = { '**': 'bold', '*': 'italic', __: 'underline' }

export type Run = { text: string } & Partial<Record<Mark, boolean>>

export type Block =
  | { type: 'paragraph'; runs: Run[] }
  /** `number` null = gạch đầu dòng. `lines`: dòng đầu, rồi các dòng xuống hàng trong cùng mục (Shift + Enter). */
  | { type: 'item'; number: number | null; depth: number; lines: Run[][] }
  /** Ảnh / video đính kèm hiện ngay tại đây. Lúc đang soạn, `key` là mã tạm của file (use-attachment-uploads.ts). */
  | { type: 'media'; key: string }

const ITEM = /^( *)(?:-|(\d{1,3})\.) +(\S.*)$/
const CONTINUATION = /^ {2,}(\S.*)$/
const MEDIA = /^\[\[media:([0-9a-f-]{36})\]\]$/

/** Mã các ảnh / video nằm giữa nội dung. */
export const mediaKeys = (text: string): Set<string> => new Set(parseAnnouncement(text).flatMap((b) => (b.type === 'media' ? b.key : [])))

/** Đổi mã ảnh / video trong nội dung, `null` = bỏ dòng đó. */
export const replaceMediaKeys = (text: string, idOf: (key: string) => string | null): string =>
  text
    .split('\n')
    .flatMap((line) => {
      const key = line.match(MEDIA)?.[1]
      if (!key) return line
      const id = idOf(key)
      return id ? `[[media:${id}]]` : []
    })
    .join('\n')
    .trim()

/**
 * App chỉ nạp Roboto đứng và tắt tự làm nghiêng (index.css), nên nơi hiện nội dung thông báo phải bật lại thì chữ nghiêng mới
 * nghiêng.
 */
export const ITALIC_TEXT = '[font-synthesis:style]'

/** Tách một dòng thành các đoạn chữ cùng kiểu. Ký hiệu không có cặp (vd "5 * 3") thì giữ nguyên là chữ. */
function parseRuns(line: string): Run[] {
  type Piece = { text: string; mark?: Mark; canOpen?: boolean; canClose?: boolean }
  const pieces: Piece[] = []
  let last = 0
  for (const m of line.matchAll(/\\([\\*_])|\*\*|__|\*/g)) {
    if (m.index > last) pieces.push({ text: line.slice(last, m.index) })
    last = m.index + m[0].length
    if (m[1]) pieces.push({ text: m[1] })
    else {
      pieces.push({
        text: m[0],
        mark: MARK_OF[m[0]],
        canOpen: last < line.length && !/\s/.test(line[last]),
        canClose: m.index > 0 && !/\s/.test(line[m.index - 1]),
      })
    }
  }
  if (last < line.length) pieces.push({ text: line.slice(last) })

  const on: Record<Mark, boolean> = { bold: false, italic: false, underline: false }
  const runs: Run[] = []
  pieces.forEach((p, i) => {
    if (p.mark) {
      const mark = p.mark
      if (on[mark] ? p.canClose : p.canOpen && pieces.some((q, j) => j > i && q.mark === mark && q.canClose)) {
        on[mark] = !on[mark]
        return
      }
    }
    const prev = runs.at(-1)
    if (prev && MARKS.every((k) => !!prev[k] === on[k])) prev.text += p.text
    else runs.push({ text: p.text, ...Object.fromEntries(MARKS.filter((k) => on[k]).map((k) => [k, true])) })
  })
  return runs
}

export function parseAnnouncement(text: string): Block[] {
  const blocks: Block[] = []
  for (const line of text.split(/\r?\n/)) {
    const media = line.match(MEDIA)
    if (media) {
      blocks.push({ type: 'media', key: media[1] })
      continue
    }
    const prev = blocks.at(-1)
    const above = prev?.type === 'item' ? prev : null
    const item = line.match(ITEM)
    if (item) {
      const depth = Math.min(Math.floor(item[1].length / 2), above ? above.depth + 1 : 0)
      blocks.push({ type: 'item', number: item[2] ? Number(item[2]) : null, depth, lines: [parseRuns(item[3])] })
      continue
    }
    const more = above && line.match(CONTINUATION)
    if (more) above.lines.push(parseRuns(more[1]))
    else blocks.push({ type: 'paragraph', runs: parseRuns(line) })
  }
  return blocks
}

/** Chữ thuần để xem trước ở chuông: bỏ ký hiệu, giữ gạch đầu dòng và số. */
export function announcementPreview(text: string): string {
  const plain = (runs: Run[]) => runs.map((r) => r.text).join('')
  const blocks = parseAnnouncement(text)
  const lines = blocks.flatMap((b) => {
    if (b.type === 'media') return []
    return b.type === 'paragraph' ? plain(b.runs) : `${b.number === null ? '•' : `${b.number}.`} ${b.lines.map(plain).join(' ')}`
  })
  return lines.filter((line) => line.trim()).join('\n') || (blocks.some((b) => b.type === 'media') ? 'Mở để xem ảnh, video' : '')
}

// ─── Trình soạn (Tiptap) ─────────────────────────────────────────────────────

const toInline = (runs: Run[]): JSONContent[] =>
  runs.map((r) => {
    const marks = MARKS.filter((k) => r[k]).map((type) => ({ type }))
    return { type: 'text', text: r.text, ...(marks.length && { marks }) }
  })

const toParagraph = (lines: Run[][]): JSONContent => {
  const content = lines.flatMap((runs, i) => [...(i ? [{ type: 'hardBreak' }] : []), ...toInline(runs)])
  return { type: 'paragraph', ...(content.length && { content }) }
}

export function toEditorDoc(text: string): JSONContent {
  const blocks = parseAnnouncement(text)
  let at = 0

  /** Gom các mục liền nhau từ cấp `depth` trở xuống thành danh sách. Đổi kiểu hoặc số không nối tiếp thì sang danh sách mới. */
  const lists = (depth: number): JSONContent[] => {
    const out: JSONContent[] = []
    let expected: number | null = null
    for (let b = blocks[at]; b?.type === 'item' && b.depth >= depth; b = blocks[at]) {
      const list = out.at(-1)
      if (b.depth > depth && list) {
        list.content!.at(-1)!.content!.push(...lists(depth + 1))
        continue
      }
      at++
      const item = { type: 'listItem', content: [toParagraph(b.lines)] }
      if (list && b.number === expected) list.content!.push(item)
      else if (b.number === null) out.push({ type: 'bulletList', content: [item] })
      else out.push({ type: 'orderedList', attrs: { start: b.number }, content: [item] })
      expected = b.number === null ? null : b.number + 1
    }
    return out
  }

  const content: JSONContent[] = []
  while (at < blocks.length) {
    const b = blocks[at]
    if (b.type === 'item') content.push(...lists(0))
    else {
      content.push(b.type === 'media' ? { type: 'media', attrs: { key: b.key } } : toParagraph([b.runs]))
      at++
    }
  }
  // Dòng trống dưới ảnh cuối để gõ tiếp, lúc lưu tự bỏ.
  if (content.at(-1)?.type === 'media') content.push({ type: 'paragraph' })
  return { type: 'doc', content }
}

/** Các dòng của một đoạn (tách ở chỗ xuống hàng), đã thành chữ kèm ký hiệu. */
function paragraphLines(node: JSONContent): string[] {
  const lines: Run[][] = [[]]
  for (const child of node.content ?? []) {
    if (child.type === 'hardBreak') lines.push([])
    else if (child.text) {
      const has = (k: Mark) => !!child.marks?.some((m) => m.type === k)
      lines.at(-1)!.push({ text: child.text, bold: has('bold'), italic: has('italic'), underline: has('underline') })
    }
  }
  return lines.map(writeRuns)
}

function writeRuns(runs: Run[]): string {
  // Tách riêng khoảng trắng: ký hiệu phải nằm sát chữ, nên khoảng trắng chỉ mang kiểu khi chữ hai bên cùng kiểu đó.
  const parts = runs.flatMap((r) => (r.text.match(/\s+|\S+/g) ?? []).map((text) => ({ ...r, text })))
  const space = (i: number) => /^\s/.test(parts[i].text)
  const around = (i: number, step: 1 | -1) => {
    let j = i
    while (parts[j] && space(j)) j += step
    return { word: parts[j], gap: parts.slice(Math.min(i, j + 1), Math.max(i + 1, j)) }
  }
  let out = ''
  let on: Run = { text: '' }
  const switchTo = (next: Run) => {
    for (const k of MARKS) if (!!on[k] !== !!next[k]) out += TOKEN[k]
    on = next
  }
  parts.forEach((p, i) => {
    if (space(i)) {
      const left = around(i, -1)
      const right = around(i, 1)
      const keep = (k: Mark) => !!left.word?.[k] && !!right.word?.[k] && [...left.gap, ...right.gap].every((g) => g[k])
      switchTo({ text: '', bold: keep('bold'), italic: keep('italic'), underline: keep('underline') })
    } else switchTo(p)
    out += p.text.replace(/[\\*_]/g, '\\$&')
  })
  switchTo({ text: '' })
  return out
}

export function fromEditorDoc(doc: JSONContent): string {
  const out: string[] = []
  const list = (node: JSONContent, depth: number) => {
    const pad = '  '.repeat(depth)
    let number = node.type === 'orderedList' ? Number(node.attrs?.start ?? 1) : null
    for (const item of node.content ?? []) {
      let first = true
      for (const child of item.content ?? []) {
        if (child.type !== 'paragraph') {
          list(child, depth + 1)
          continue
        }
        for (const line of paragraphLines(child)) {
          if (!line.trim()) continue
          out.push(first ? `${pad}${number === null ? '-' : `${number++}.`} ${line.trim()}` : `${pad}  ${line.trim()}`)
          first = false
        }
      }
    }
  }
  // Đoạn thụt đầu dòng ngay sau một mục: bỏ phần thụt, để khi mở lại không bị hiểu là dòng nối của mục đó.
  let afterItem = false
  for (const node of doc.content ?? []) {
    if (node.type === 'media') {
      out.push(`[[media:${node.attrs?.key}]]`)
      afterItem = false
      continue
    }
    if (node.type !== 'paragraph') {
      list(node, 0)
      afterItem = true
      continue
    }
    for (const line of paragraphLines(node)) {
      out.push(afterItem ? line.trim() : line.trimEnd())
      afterItem = ITEM.test(out.at(-1)!)
    }
  }
  return out.join('\n').trim()
}
