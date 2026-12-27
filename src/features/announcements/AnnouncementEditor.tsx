import { Slice } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import { EditorContent, ReactNodeViewRenderer, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, ImagePlus, Italic, List, ListOrdered, Underline } from 'lucide-react'
import { useImperativeHandle, useLayoutEffect, useRef, useState, type ComponentType, type Ref } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { fromEditorDoc, ITALIC_TEXT, toEditorDoc } from './announcement-format'
import { hasFiles, hasMedia, MEDIA_ACCEPT, pastedFiles } from './attachments'
import { cursorAfter, insertAtSelection, insertMedia, MediaContext, MediaDocument, mediaNode, moveMedia, slotAtHeight } from './editor-media'
import { EmojiPicker } from './EmojiPicker'
import { MediaView } from './MediaView'
import { cleanPastedHtml, hasPastedImages, placePastedImages } from './pasted-html'
import { scrollAtEdge } from './pointer-drag'
import type { AttachmentUploads } from './use-attachment-uploads'

/** Chỉ bật những gì announcement-format.ts lưu được; link dán vào vẫn là chữ, lúc xem tự thành link bấm được. */
const EXTENSIONS = [
  MediaDocument,
  mediaNode(() => ReactNodeViewRenderer(MediaView)),
  StarterKit.configure({
    document: false,
    dropcursor: false,
    heading: false,
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    link: false,
    trailingNode: false,
  }),
]

/** Kéo ảnh / video từ danh sách đính kèm vào nội dung. */
export interface EditorHandle {
  /** Đang kéo tới điểm này: hiện vạch chỉ chỗ đặt. false = ngoài ô soạn. */
  over: (x: number, y: number) => boolean
  /** Thả vào chỗ vạch đang chỉ. */
  drop: (keys: string[]) => void
  leave: () => void
}

/**
 * Ô soạn nội dung thông báo: đậm, nghiêng, gạch chân, gạch đầu dòng, đánh số, icon; dán từ nơi khác vẫn giữ các định dạng này.
 * Ảnh / video thả vào đâu thì nằm ở đó, kéo để đổi chỗ. `value` chỉ đọc lúc mở (form gắn lại ô này mỗi lần mở hộp thoại), sau đó ô
 * tự giữ nội dung và báo ra bằng `onChange`.
 */
export function AnnouncementEditor({
  ref,
  id,
  labelledBy,
  value,
  onChange,
  announcementId,
  uploads,
}: {
  ref: Ref<EditorHandle>
  id: string
  labelledBy: string
  value: string
  onChange: (value: string) => void
  /** Có khi sửa thông báo, để xem lại ảnh đã gửi. */
  announcementId?: string
  uploads: AttachmentUploads
}) {
  const box = useRef<HTMLDivElement>(null)
  /** Chỗ sẽ đặt nếu thả lúc này. */
  const target = useRef<number | null>(null)
  /** Độ cao vạch chỉ chỗ, tính từ mép trên ô soạn. */
  const [line, setLine] = useState<number | null>(null)
  // Trình soạn giữ các hàm xử lý của lần vẽ đầu; gọi qua ref để luôn dùng danh sách file mới nhất.
  const addFiles = useRef(uploads.add)
  useLayoutEffect(() => {
    addFiles.current = uploads.add
  })

  const editor = useEditor({
    extensions: EXTENSIONS,
    content: toEditorDoc(value),
    onUpdate: ({ editor: e }) => onChange(fromEditorDoc(e.getJSON())),
    editorProps: {
      attributes: {
        id,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': labelledBy,
        class: cn(
          'max-h-80 min-h-44 overflow-y-auto overscroll-contain px-2.5 py-2 text-base leading-6 break-words outline-none md:max-h-[26rem] md:min-h-64 md:pointer-fine:text-sm',
          ITALIC_TEXT,
          '[&_strong]:font-bold [&_u]:underline-offset-2',
          '[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol>li:has(>p:first-child>strong:first-child)]:marker:font-bold',
        ),
      },
      handleDOMEvents: {
        // Dán file hoặc ảnh chụp màn hình: ảnh, video vào chỗ con trỏ, file khác vào danh sách đính kèm. Dán chữ lẫn ảnh: tải ảnh về
        // trước. Bắt ở đây chứ không ở handlePaste, vì lúc đó transformPastedHTML đã chạy và báo mất ảnh.
        paste: (_view, event) => {
          const files = pastedFiles(event.clipboardData)
          const html = event.clipboardData?.getData('text/html') ?? ''
          if (files.length) insertAtCursor(files)
          else if (hasPastedImages(html)) void pasteWithImages(html)
          else return false
          event.preventDefault()
          return true
        },
        dragover: (_view, event) => {
          if (!hasMedia(event)) return false
          event.preventDefault()
          over(event.clientX, event.clientY)
          return true
        },
        dragleave: (view, event) => {
          if (!view.dom.contains(event.relatedTarget as globalThis.Node | null)) leave()
          return false
        },
        // preventDefault cũng là dấu để mục Đính kèm (nghe trên cả trang) biết file đã có chỗ.
        drop: (_view, event) => {
          if (!hasFiles(event)) return false
          event.preventDefault()
          over(event.clientX, event.clientY)
          drop(addFiles.current(Array.from(event.dataTransfer!.files), true))
          return true
        },
      },
      transformPastedHTML: cleanPastedHtml,
      // Dán chữ thuần: giữ dòng trống, và hiểu "- ", "1. ", **đậm** như lúc soạn.
      clipboardTextParser: (text, _context, _plain, view) =>
        Slice.maxOpen(view.state.schema.nodeFromJSON(toEditorDoc(text.trim())).content),
    },
  })

  const over = (x: number, y: number) => {
    const area = box.current?.getBoundingClientRect()
    if (!area || x < area.left || x > area.right || y < area.top || y > area.bottom) {
      leave()
      return false
    }
    scrollAtEdge(editor.view.dom, y)
    const found = slotAtHeight(editor.view, y)
    target.current = found.slot
    setLine(Math.max(2, Math.min(found.y - area.top, area.height - 2)))
    return true
  }
  const leave = () => {
    target.current = null
    setLine(null)
  }
  const insert = (keys: string[], place: (tr: Transaction) => number) => {
    if (!keys.length) return
    const { tr } = editor.state
    editor.view.dispatch(cursorAfter(tr, place(tr)).scrollIntoView())
    editor.view.focus()
  }
  const insertAtCursor = (files: File[]) => {
    const keys = addFiles.current(files, true)
    insert(keys, (tr) => insertAtSelection(tr, keys))
  }
  const pasteWithImages = async (html: string) => {
    // Ảnh nhúng sẵn có ngay; ảnh trên web chậm thì mới báo đang tải.
    let loading: string | number | undefined
    const timer = setTimeout(() => (loading = toast.loading('Đang lấy ảnh trong phần vừa dán…')), 400)
    const ready = await placePastedImages(html, (files) => (editor.isDestroyed ? [] : addFiles.current(files, true)))
    clearTimeout(timer)
    if (loading !== undefined) toast.dismiss(loading)
    if (!editor.isDestroyed) editor.view.pasteHTML(ready)
  }
  const drop = (keys: string[]) => {
    const slot = target.current
    if (slot !== null) insert(keys, (tr) => insertMedia(tr, slot, keys))
    leave()
  }
  const moveTo = (pos: number, slot: number | null) => {
    const tr = slot === null ? null : moveMedia(editor.state, pos, slot)
    if (tr) editor.view.dispatch(tr)
  }
  useImperativeHandle(ref, () => ({ over, drop, leave }))

  return (
    <div className="overflow-hidden rounded-lg border border-input transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30">
      <Toolbar editor={editor} onFiles={insertAtCursor} />
      <div ref={box} className="relative">
        <MediaContext
          value={{
            announcementId,
            uploads,
            moveTo,
            over,
            drop: (pos) => {
              moveTo(pos, target.current)
              leave()
            },
            leave,
          }}
        >
          <EditorContent editor={editor} />
        </MediaContext>
        <Placeholder editor={editor} />
        {line !== null && (
          <div aria-hidden data-drop-line className="pointer-events-none absolute inset-x-1.5 h-0.5 -translate-y-1/2 rounded-full bg-primary" style={{ top: line }} />
        )}
      </div>
    </div>
  )
}

function Placeholder({ editor }: { editor: Editor }) {
  const empty = useEditorState({
    editor,
    selector: ({ editor: e }) => e.state.doc.childCount === 1 && e.state.doc.firstChild?.type.name === 'paragraph' && !e.state.doc.firstChild.childCount,
  })
  return (
    empty && (
      <p aria-hidden className="pointer-events-none absolute inset-x-2.5 top-2 text-base leading-6 text-muted-foreground md:pointer-fine:text-sm">
        Soạn nội dung<span className="hidden pointer-fine:inline">, kéo thả hoặc dán ảnh, video vào đúng chỗ cần đặt</span>
      </p>
    )
  )
}

/** Màn hẹp thì các nút chia đều bề ngang, để không nút nào bị đẩy ra ngoài. */
const TOOL = 'size-8 pointer-coarse:size-11 max-sm:w-auto max-sm:min-w-0 max-sm:flex-1'

function Toolbar({ editor, onFiles }: { editor: Editor; onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
    }),
  })
  const run = () => editor.chain().focus()
  return (
    <div role="toolbar" aria-label="Định dạng nội dung" className="flex items-center gap-0.5 border-b bg-muted/40 p-1">
      <Tool label="Đậm" icon={Bold} active={active.bold} onClick={() => run().toggleBold().run()} />
      <Tool label="Nghiêng" icon={Italic} active={active.italic} onClick={() => run().toggleItalic().run()} />
      <Tool label="Gạch chân" icon={Underline} active={active.underline} onClick={() => run().toggleUnderline().run()} />
      <span className="mx-1 h-5 w-px bg-border max-sm:hidden" />
      <Tool label="Gạch đầu dòng" icon={List} active={active.bullet} onClick={() => run().toggleBulletList().run()} />
      <Tool label="Đánh số" icon={ListOrdered} active={active.ordered} onClick={() => run().toggleOrderedList().run()} />
      <span className="mx-1 h-5 w-px bg-border max-sm:hidden" />
      <EmojiPicker
        label="Chèn icon vào nội dung"
        align="start"
        className={TOOL}
        onPick={(emoji) =>
          run()
            .command(({ tr }) => {
              tr.insertText(emoji)
              return true
            })
            .run()
        }
      />
      <Tool label="Chèn ảnh, video" icon={ImagePlus} active={false} onClick={() => input.current?.click()} />
      <input
        ref={input}
        type="file"
        accept={MEDIA_ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
    </div>
  )
}

function Tool({
  label,
  icon: Icon,
  active,
  onClick,
}: {
  label: string
  icon: ComponentType
  active: boolean
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn(TOOL, active && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary')}
      // Giữ vùng chữ đang chọn: bấm nút không lấy mất con trỏ của ô soạn.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon />
    </Button>
  )
}
