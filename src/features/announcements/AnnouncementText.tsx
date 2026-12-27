import { Fragment, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { ITALIC_TEXT, parseAnnouncement, type Run } from './announcement-format'

const URL_PATTERN = /(https?:\/\/[^\s]+)/g
/** Dấu câu ngay sau link không thuộc link: "xem https://vcb.vn." */
const TRAILING = /[.,;:!?)\]]+$/

/**
 * Nội dung thông báo: giữ xuống dòng và định dạng admin soạn (announcement-format.ts), link bấm được. `renderMedia`: vẽ ảnh / video
 * đặt giữa nội dung, xem AnnouncementBody.
 */
export function AnnouncementText({ text, renderMedia }: { text: string; renderMedia: (id: string) => ReactNode }) {
  return (
    <div className={cn('text-sm leading-6 break-words whitespace-pre-wrap', ITALIC_TEXT)}>
      {parseAnnouncement(text).map((b, i) =>
        b.type === 'media' ? (
          <Fragment key={i}>{renderMedia(b.key)}</Fragment>
        ) : b.type === 'paragraph' ? (
          <p key={i}>{b.runs.length ? <Runs runs={b.runs} /> : <br />}</p>
        ) : (
          <div key={i} className={cn('relative', b.number === null ? 'pl-5' : 'pl-6')} style={{ marginLeft: `${b.depth * 1.25}rem` }}>
            <span className={cn('absolute left-0', b.number === null ? 'pl-1.5' : 'tabular-nums', b.lines[0][0]?.bold && 'font-bold')}>
              {b.number === null ? '•' : `${b.number}.`}
            </span>
            {b.lines.map((runs, j) => (
              <p key={j}>
                <Runs runs={runs} />
              </p>
            ))}
          </div>
        ),
      )}
    </div>
  )
}

function Runs({ runs }: { runs: Run[] }) {
  return runs.map((r, i) => {
    const text = <Linked text={r.text} />
    if (!r.bold && !r.italic && !r.underline) return <Fragment key={i}>{text}</Fragment>
    const Tag = r.bold ? 'strong' : r.italic ? 'em' : 'span'
    return (
      <Tag key={i} className={cn(r.bold && 'font-bold', r.italic && 'italic', r.underline && 'underline underline-offset-2')}>
        {text}
      </Tag>
    )
  })
}

function Linked({ text }: { text: string }) {
  return text.split(URL_PATTERN).map((part, i) => {
    if (i % 2 === 0) return part
    const tail = part.match(TRAILING)?.[0] ?? ''
    const url = tail ? part.slice(0, -tail.length) : part
    return (
      <Fragment key={i}>
        <a href={url} target="_blank" rel="noreferrer" className="font-medium break-all text-primary underline underline-offset-2">
          {url}
        </a>
        {tail}
      </Fragment>
    )
  })
}
