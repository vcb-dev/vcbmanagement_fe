import { toast } from 'sonner'
import { checkFile, MAX_FILES, pastedName } from './attachments'

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
const IMAGE_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }
const DOWNLOAD_TIMEOUT_MS = 10_000

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const bareUrl = (s: string) => s.trim().replace(/^https?:\/\//, '').replace(/\/$/, '')

/** Ảnh tải về được trong phần dán. Ảnh copy từ Word trỏ vào file tạm trên máy (file://), trình duyệt không cho đọc. */
const pictures = (doc: Document) =>
  [...doc.querySelectorAll('img')].filter((img) => !EMOJI.test(img.alt) && /^(https?|data|blob):/i.test(img.getAttribute('src') ?? ''))

export const hasPastedImages = (html: string) => /<img\b/i.test(html) && pictures(parse(html)).length > 0

/** null = trang gốc không cho tải, sai loại hoặc quá lớn. */
async function download(img: HTMLImageElement, index: number): Promise<File | null> {
  try {
    const res = await fetch(img.getAttribute('src')!, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) })
    const blob = await res.blob()
    const type = blob.type.split(';')[0]
    if (!res.ok || !IMAGE_EXT[type]) return null
    const file = new File([blob], `${pastedName(index)}.${IMAGE_EXT[type]}`, { type })
    return 'kind' in checkFile(file) ? file : null
  } catch {
    return null
  }
}

const isBlank = (el: Element) => !el.textContent?.trim() && !el.querySelector('img, [data-media]')

/** Đưa khối ảnh ra cấp ngoài cùng: đoạn đang chứa nó tách làm hai; nằm trong danh sách thì xuống sau mục đó, số vẫn nối tiếp. */
function liftToTop(media: Element) {
  const { body } = media.ownerDocument
  let item: Element | null = null
  for (let el = media.closest('li'); el; el = el.parentElement?.closest('li') ?? null) item = el
  item?.after(media)
  for (let parent = media.parentElement; parent && parent !== body; parent = media.parentElement) {
    const rest = parent.cloneNode(false) as Element
    while (media.nextSibling) rest.append(media.nextSibling)
    parent.after(media, rest)
    if (parent instanceof HTMLOListElement) (rest as HTMLOListElement).start = parent.start + parent.querySelectorAll(':scope > li').length
    if (isBlank(parent)) parent.remove()
    if (isBlank(rest)) rest.remove()
  }
}

/** Tải các ảnh trong phần dán, giao cho `add` (trả về mã từng ảnh) rồi thay bằng khối ảnh ở đúng chỗ. Ảnh không tải được giữ nguyên thẻ. */
export async function placePastedImages(html: string, add: (files: File[]) => string[]): Promise<string> {
  const doc = parse(html)
  const images = pictures(doc).slice(0, MAX_FILES)
  const files = await Promise.all(images.map(download))
  const loaded = images.filter((_, i) => files[i])
  const keys = add(files.filter((f) => f !== null))
  // Từ dưới lên, để các ảnh trong cùng một mục giữ đúng thứ tự.
  for (let i = keys.length - 1; i >= 0; i--) {
    const media = doc.createElement('div')
    media.dataset.media = keys[i]
    loaded[i].replaceWith(media)
    liftToTop(media)
  }
  return doc.body.innerHTML
}

/** Dọn nội dung dán từ Lark, Word, web: icon dạng ảnh thành icon chữ, tiêu đề thành chữ đậm, link giữ lại địa chỉ. */
export function cleanPastedHtml(html: string): string {
  const doc = parse(html)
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
  if (lostImage) toast.info('Có ảnh không dán kèm chữ được. Hãy sao chép riêng từng ảnh rồi dán vào đúng chỗ.')
  return doc.body.innerHTML
}
