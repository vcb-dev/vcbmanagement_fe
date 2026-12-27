import { Slice } from '@tiptap/pm/model'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, Italic, List, ListOrdered, Underline } from 'lucide-react'
import type { ComponentType } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { fromEditorDoc, ITALIC_TEXT, toEditorDoc } from './announcement-format'
import { pastedFiles } from './attachments'
import { EmojiPicker } from './EmojiPicker'

/** Chỉ bật những gì announcement-format.ts lưu được; link dán vào vẫn là chữ, lúc xem tự thành link bấm được. */
const EXTENSIONS = [
  StarterKit.configure({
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

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
const bareUrl = (s: string) => s.trim().replace(/^https?:\/\//, '').replace(/\/$/, '')

/** Dọn nội dung dán từ Lark, Word, web: icon dạng ảnh thành icon chữ, tiêu đề thành chữ đậm, link giữ lại địa chỉ. */
function cleanPastedHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  let lostImage = false
  for (const img of doc.querySelectorAll('img')) {
    if (EMOJI.test(img.alt)) img.replaceWith(img.alt)
    else {
      img.remove()
      lostImage = true
    }
  }
  for (const heading of doc.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    const strong = doc.createElement('strong')
    strong.append(...heading.childNodes)
    heading.append(strong)
  }
  for (const link of doc.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href') ?? ''
    const text = link.textContent ?? ''
    if (!/^https?:\/\//.test(href) || !text.trim()) continue
    if (bareUrl(text) === bareUrl(href)) link.textContent = href
    else if (!text.includes(href)) link.append(` (${href})`)
  }
  if (lostImage) toast.info('Ảnh trong phần vừa dán đã được bỏ. Thêm ảnh ở mục Đính kèm bên dưới.')
  return doc.body.innerHTML
}

/**
 * Ô soạn nội dung thông báo: đậm, nghiêng, gạch chân, gạch đầu dòng, đánh số, icon; dán từ nơi khác vẫn giữ các định dạng này.
 * `value` chỉ đọc lúc mở (form gắn lại ô này mỗi lần mở hộp thoại), sau đó ô tự giữ nội dung và báo ra bằng `onChange`.
 */
export function AnnouncementEditor({
  id,
  labelledBy,
  value,
  onChange,
}: {
  id: string
  labelledBy: string
  value: string
  onChange: (value: string) => void
}) {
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
          'max-h-80 min-h-44 overflow-y-auto md:max-h-[26rem] md:min-h-64 overscroll-contain px-2.5 py-2 text-base leading-6 break-words outline-none md:pointer-fine:text-sm',
          ITALIC_TEXT,
          '[&_strong]:font-bold [&_u]:underline-offset-2',
          '[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol>li:has(>p:first-child>strong:first-child)]:marker:font-bold',
        ),
      },
      // Dán file hoặc ảnh chụp màn hình: để mục Đính kèm nhận (AttachmentsField nghe trên cả trang).
      handlePaste: (_view, event) => pastedFiles(event.clipboardData).length > 0,
      transformPastedHTML: cleanPastedHtml,
      // Dán chữ thuần: giữ dòng trống, và hiểu "- ", "1. ", **đậm** như lúc soạn.
      clipboardTextParser: (text, _context, _plain, view) =>
        Slice.maxOpen(view.state.schema.nodeFromJSON(toEditorDoc(text.trim())).content),
    },
  })

  return (
    <div className="overflow-hidden rounded-lg border border-input transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30">
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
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
      <span className="mx-1 h-5 w-px bg-border" />
      <Tool label="Gạch đầu dòng" icon={List} active={active.bullet} onClick={() => run().toggleBulletList().run()} />
      <Tool label="Đánh số" icon={ListOrdered} active={active.ordered} onClick={() => run().toggleOrderedList().run()} />
      <span className="mx-1 h-5 w-px bg-border" />
      <EmojiPicker
        label="Chèn icon vào nội dung"
        align="start"
        className="size-8 pointer-coarse:size-11"
        onPick={(emoji) =>
          run()
            .command(({ tr }) => {
              tr.insertText(emoji)
              return true
            })
            .run()
        }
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
      className={cn('size-8 pointer-coarse:size-11', active && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary')}
      // Giữ vùng chữ đang chọn: bấm nút không lấy mất con trỏ của ô soạn.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon />
    </Button>
  )
}
