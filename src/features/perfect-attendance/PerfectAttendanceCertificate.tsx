import { cn } from '@/lib/utils'
import medal from './medal.webp'

/**
 * Huy chương vàng khắc bông hoa logo Viễn Chí Bảo, treo trên ruy băng từ mép trên popup. Cỡ theo biến `--medal` (bề ngang ảnh);
 * ảnh 540 × 892, mặt huy chương tâm ở 69% chiều cao, rộng 91% bề ngang. Mở popup thì thả xuống, đung đưa rồi một vệt sáng
 * lướt qua mặt huy chương, chạy một lượt (animation `award-*` trong index.css).
 */
export function PerfectAttendanceMedal({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('award-swing w-(--medal)', className)}>
      <img src={medal} alt="" width={540} height={892} className="block h-auto w-full max-w-none" />
      <span className="absolute top-[69.2%] left-1/2 aspect-square w-[91%] -translate-1/2 overflow-hidden rounded-full">
        <span className="award-sheen absolute inset-y-[-20%] left-0 w-2/5" />
      </span>
    </div>
  )
}

/** Vân khắc kiểu giấy chứng nhận: các hình bầu dục mảnh xoay quanh một tâm. */
export function PerfectAttendanceGuilloche({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="-200 -200 400 400" className={className} fill="none" stroke="currentColor" strokeWidth="0.6">
      {Array.from({ length: 30 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 6})`}>
          <ellipse rx="196" ry="86" />
          <ellipse rx="150" ry="116" />
        </g>
      ))}
    </svg>
  )
}

const CORNERS = ['top-0 left-0', 'top-0 right-0 rotate-90', 'right-0 bottom-0 rotate-180', 'bottom-0 left-0 -rotate-90']

/** Khung viền đôi, bốn góc lượn vào trong ôm một bông hoa nhỏ. Màu theo `currentColor`. */
export function PerfectAttendanceFrame({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('pointer-events-none absolute', className)}>
      <span className="absolute inset-x-[30px] top-0 h-[5px] border-y border-current" />
      <span className="absolute inset-x-[30px] bottom-0 h-[5px] border-y border-current" />
      <span className="absolute inset-y-[30px] left-0 w-[5px] border-x border-current" />
      <span className="absolute inset-y-[30px] right-0 w-[5px] border-x border-current" />
      {CORNERS.map((position) => (
        <svg key={position} viewBox="0 0 30 30" className={cn('absolute size-[30px]', position)} fill="none" stroke="currentColor">
          <path d="M30 .5H22A21.5 21.5 0 0 1 .5 22V30M30 4.5H25.6A25.5 25.5 0 0 1 4.5 25.6V30" />
          <path
            transform="translate(7.5 7.5) rotate(45)"
            fill="currentColor"
            stroke="none"
            d="M0-7.4Q2.9-3.9 0-.9Q-2.9-3.9 0-7.4ZM0 7.4Q2.9 3.9 0 .9Q-2.9 3.9 0 7.4ZM-7.4 0Q-3.9 2.9-.9 0Q-3.9-2.9-7.4 0ZM7.4 0Q3.9 2.9.9 0Q3.9-2.9 7.4 0Z"
          />
        </svg>
      ))}
    </div>
  )
}
