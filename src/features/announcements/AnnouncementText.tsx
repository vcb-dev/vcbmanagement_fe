import { cn } from '@/lib/utils'

const URL_PATTERN = /(https?:\/\/[^\s]+)/g
/** Dấu câu ngay sau link không thuộc link: "xem https://vcb.vn." */
const TRAILING = /[.,;:!?)\]]+$/

/** Nội dung thông báo: giữ nguyên xuống dòng admin gõ, link bấm được. */
export function AnnouncementText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cn('text-sm leading-6 break-words whitespace-pre-wrap', className)}>
      {text.split(URL_PATTERN).map((part, i) => {
        if (i % 2 === 0) return part
        const tail = part.match(TRAILING)?.[0] ?? ''
        const url = tail ? part.slice(0, -tail.length) : part
        return (
          <span key={i}>
            <a href={url} target="_blank" rel="noreferrer" className="font-medium break-all text-primary underline underline-offset-2">
              {url}
            </a>
            {tail}
          </span>
        )
      })}
    </p>
  )
}
