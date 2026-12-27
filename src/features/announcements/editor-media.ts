import { mergeAttributes, Node, type NodeViewRenderer } from '@tiptap/react'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, Selection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { createContext } from 'react'
import type { AttachmentUploads } from './use-attachment-uploads'

/**
 * Ảnh / video đặt giữa nội dung thông báo: một khối riêng ở cấp ngoài cùng, chỉ giữ `key` của file (use-attachment-uploads.ts).
 * Đặt được giữa các đoạn và giữa các mục của danh sách: khi đó danh sách tách làm hai, số thứ tự vẫn nối tiếp.
 */
export const MediaDocument = Node.create({ name: 'doc', topNode: true, content: '(block | media)+' })

export const mediaNode = (view?: () => NodeViewRenderer) =>
  Node.create({
    name: 'media',
    atom: true,
    addAttributes: () => ({
      key: {
        default: null,
        parseHTML: (el: HTMLElement) => el.dataset.media,
        renderHTML: ({ key }: { key: string }) => ({ 'data-media': key }),
      },
    }),
    parseHTML: () => [{ tag: 'div[data-media]' }],
    renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes)],
    addNodeView: () => view?.() ?? null,
    // Khối cuối cùng là ảnh thì luôn có một dòng trống bên dưới để gõ tiếp (dòng trống cuối không lưu).
    addProseMirrorPlugins: () => [
      new Plugin({
        appendTransaction: (_trs, _old, { doc, schema, tr }) =>
          doc.lastChild?.type.name === 'media' ? tr.insert(doc.content.size, schema.nodes.paragraph.create()) : null,
      }),
    ],
  })

const isList = (node: PMNode | null) => node?.type.name === 'bulletList' || node?.type.name === 'orderedList'
const startOf = (list: PMNode) => Number(list.attrs.start ?? 1)

/** Mọi chỗ đặt được ảnh, từ trên xuống: đầu, giữa các khối, giữa các mục của danh sách, cuối. */
export function mediaSlots(doc: PMNode): number[] {
  const slots = [0]
  doc.forEach((node, offset) => {
    if (isList(node)) node.forEach((_item, at, i) => i > 0 && slots.push(offset + 1 + at))
    slots.push(offset + node.nodeSize)
  })
  // Dòng trống cuối cùng để gõ tiếp: đặt trước nó, không đặt sau.
  if (doc.lastChild?.type.name === 'paragraph' && !doc.lastChild.childCount) slots.pop()
  return slots
}

/** Đặt ảnh vào `slot`, trả về vị trí ngay sau ảnh. */
export function insertMedia(tr: Transaction, slot: number, keys: string[]): number {
  const $slot = tr.doc.resolve(slot)
  let at = slot
  if ($slot.depth === 1) {
    const list = $slot.parent
    const attrs = list.type.name === 'orderedList' ? { ...list.attrs, start: startOf(list) + $slot.index() } : list.attrs
    tr.split(slot, 1, [{ type: list.type, attrs }])
    at = slot + 1
  }
  const nodes = keys.map((key) => tr.doc.type.schema.nodes.media.create({ key }))
  tr.insert(at, nodes)
  return at + nodes.length
}

/** Bỏ khối ảnh ở `pos`; hai nửa danh sách vốn liền nhau thì nối lại. */
export function removeMedia(tr: Transaction, pos: number): Transaction {
  tr.delete(pos, pos + 1)
  const { nodeBefore: a, nodeAfter: b } = tr.doc.resolve(pos)
  const joins = a && b && isList(a) && a.type === b.type && (a.type.name === 'bulletList' || startOf(b) === startOf(a) + a.childCount)
  return joins ? tr.join(pos) : tr
}

/** Chuyển khối ảnh từ `pos` tới `slot` trong một bước hoàn tác. null = không đổi gì. */
export function moveMedia(state: EditorState, pos: number, slot: number): Transaction | null {
  if (slot === pos || slot === pos + 1) return null
  const { tr } = state
  insertMedia(tr, slot, [state.doc.nodeAt(pos)!.attrs.key])
  return removeMedia(tr, tr.mapping.map(pos))
}

/** Chỗ kế trên / kế dưới của khối ảnh ở `pos`, null = đã ở đầu / cuối. */
export function nextSlot(doc: PMNode, pos: number, step: 1 | -1): number | null {
  const slots = mediaSlots(doc)
  return slots[step === -1 ? slots.indexOf(pos) - 1 : slots.indexOf(pos + 1) + 1] ?? null
}

/**
 * Đặt ảnh tại con trỏ, trả về vị trí ngay sau ảnh; chữ đang bôi đen được thay bằng ảnh. Con trỏ ở giữa đoạn thì đoạn tách làm hai,
 * ở đầu / cuối đoạn thì ảnh nằm trước / sau đoạn, trong danh sách thì sau mục đang đứng (để không sinh thêm mục).
 */
export function insertAtSelection(tr: Transaction, keys: string[]): number {
  if (!(tr.selection instanceof NodeSelection)) tr.deleteSelection()
  let { $to } = tr.selection
  if (!$to.depth) return insertMedia(tr, $to.pos, keys)
  if (isList($to.node(1))) return insertMedia(tr, $to.index(1) === $to.node(1).childCount - 1 ? $to.after(1) : $to.after(2), keys)

  const { nodeBefore, nodeAfter, pos } = $to
  if (nodeBefore && nodeAfter) {
    // Chỗ xuống hàng, khoảng trắng dính hai bên ảnh thì bỏ, không thì dư dòng trống hoặc thụt đầu dòng.
    const extra = (node: PMNode, space: RegExp) => (node.type.name === 'hardBreak' ? 1 : (node.text?.match(space)?.[0].length ?? 0))
    const from = pos - extra(nodeBefore, /\s+$/)
    tr.delete(from, pos + extra(nodeAfter, /^\s+/))
    $to = tr.doc.resolve(from)
  }
  if (!$to.parentOffset) return insertMedia(tr, $to.before(1), keys)
  if ($to.parentOffset === $to.parent.content.size) return insertMedia(tr, $to.after(1), keys)
  tr.split($to.pos)
  return insertMedia(tr, $to.pos + 1, keys)
}

/** Con trỏ về ngay sau ảnh vừa đặt. Chỉ nhận chỗ gõ được chữ: đang chọn chính tấm ảnh mà gõ thì chữ sẽ đè mất ảnh. */
export function cursorAfter(tr: Transaction, pos: number): Transaction {
  if (pos === tr.doc.content.size) tr.insert(pos, tr.doc.type.schema.nodes.paragraph.create())
  const next = Selection.findFrom(tr.doc.resolve(pos), 1, true) ?? Selection.findFrom(tr.doc.resolve(pos), -1, true)
  return next ? tr.setSelection(next) : tr
}

const rectAt = (view: EditorView, pos: number) => (view.nodeDOM(pos) as HTMLElement | null)?.getBoundingClientRect?.()

/** Chỗ đặt gần độ cao `y` nhất trên màn hình, kèm độ cao để vẽ vạch chỉ chỗ. */
export function slotAtHeight(view: EditorView, y: number): { slot: number; y: number } {
  const { doc } = view.state
  return mediaSlots(doc)
    .map((slot) => {
      const { nodeBefore, nodeAfter } = doc.resolve(slot)
      const above = nodeBefore && rectAt(view, slot - nodeBefore.nodeSize)?.bottom
      const below = nodeAfter && rectAt(view, slot)?.top
      return { slot, y: above != null && below != null ? (above + below) / 2 : (above ?? below ?? 0) }
    })
    .reduce((best, s) => (Math.abs(s.y - y) < Math.abs(best.y - y) ? s : best))
}

/** Việc của ô soạn mà từng khối ảnh (MediaView) cần gọi tới. */
export const MediaContext = createContext<{
  announcementId?: string
  uploads: AttachmentUploads
  moveTo: (pos: number, slot: number | null) => void
  over: (x: number, y: number) => boolean
  drop: (pos: number) => void
  leave: () => void
} | null>(null)
