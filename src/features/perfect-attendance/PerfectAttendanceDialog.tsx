import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { formatMonth } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PerfectAttendanceFrame, PerfectAttendanceGuilloche, PerfectAttendanceMedal } from './PerfectAttendanceCertificate'

const num = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })

export interface PerfectAttendanceCelebration {
  month: string
  machineWorkdays: number
  standardWorkdays: number
}

/**
 * Popup chúc mừng đạt chuyên cần, hiện ngay khi nhân sự xác nhận công của tháng đó. Đặt ở trang, không đặt trong nút xác nhận:
 * xác nhận xong thì nút biến mất. Cả popup là một tấm bằng khen: giấy ngà, khung vàng đồng, huy chương treo ruy băng đỏ.
 */
export function PerfectAttendanceDialog({
  celebration,
  open,
  name,
  onClose,
}: {
  /** Giữ nguyên khi đóng để nội dung không mất giữa lúc popup mờ dần. */
  celebration: PerfectAttendanceCelebration | null
  open: boolean
  name?: string | null
  onClose: () => void
}) {
  if (!celebration) return null
  const displayName = name?.trim() || 'bạn'
  const stats: { value: string; of?: string; label: string }[] = [
    { value: num(celebration.machineWorkdays), of: num(celebration.standardWorkdays), label: 'công máy' },
    { value: '0', label: 'lần quên in/out' },
    { value: '0', label: 'phút đi muộn' },
  ]
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="block overflow-x-hidden bg-[#fdf6e8] p-0 text-center text-[#5c4326] ring-[#b98a3f]/40 sm:max-w-[26rem] dark:bg-[#1f160c] dark:text-[#e9dabf]"
      >
        {/* Cao theo nội dung (không theo khung cuộn) để khung viền ôm hết tấm bằng khi màn hình thấp phải cuộn. */}
        <div className="relative isolate overflow-hidden bg-[radial-gradient(circle_at_50%_var(--medal-y),#fff,transparent_15rem)] px-8 pt-[calc(var(--medal-y)+var(--medal)*0.56)] pb-8 [--medal-y:8.5rem] [--medal:10.5rem] sm:px-10 sm:pb-9 dark:bg-[radial-gradient(circle_at_50%_var(--medal-y),#4a3519,transparent_15rem)] [@media(max-height:44rem)]:[--medal-y:6.25rem] [@media(max-height:44rem)]:[--medal:7.75rem]">
          {/* Vân nền nằm gọn trong khung và tan hết trước dòng chữ đầu tiên. */}
          <div className="absolute inset-4 -z-10 overflow-hidden">
            <PerfectAttendanceGuilloche className="absolute top-[calc(var(--medal-y)-1rem)] left-1/2 size-[25rem] max-w-none -translate-1/2 mask-[linear-gradient(#000_54%,transparent_71%)] text-[#c99a4e]/45 dark:text-[#d9ac66]/30 [@media(max-height:44rem)]:size-[18.5rem]" />
          </div>
          <PerfectAttendanceFrame className="inset-2.5 -z-10 text-[#c99a4e] dark:text-[#b98a3f]" />
          <PerfectAttendanceMedal className="absolute top-[calc(var(--medal-y)-var(--medal)*1.143)] left-[calc(50%-var(--medal)/2)]" />

          <DialogTitle className="text-base leading-6 font-medium">
            Chúc mừng{' '}
            <span
              className={cn(
                'award-type my-0.5 block text-balance text-[#9a1b2c] dark:text-[#f6d79b]',
                displayName.length > 20 ? 'text-[1.625rem]/[1.3]' : 'text-[2.125rem]/[1.3]',
              )}
            >
              {displayName}
            </span>{' '}
            đã đạt chuyên cần <span className="whitespace-nowrap">{formatMonth(celebration.month).toLowerCase()}</span>
          </DialogTitle>

          <dl className="mt-5 grid grid-cols-[auto_auto_auto] divide-x max-sm:-mx-3 divide-[#c99a4e]/45 [@media(max-height:44rem)]:mt-4">
            {stats.map(({ value, of, label }) => (
              <div key={label} className="flex flex-col px-1.5">
                <dt className="order-last text-[13px] leading-5 text-[#73552f] dark:text-[#cdb48c]">{label}</dt>
                <dd className="award-type text-[1.625rem]/9 whitespace-nowrap lining-nums">
                  {value}
                  {of && <span className="text-base text-[#73552f] dark:text-[#cdb48c]"> / {of}</span>}
                </dd>
              </div>
            ))}
          </dl>

          <DialogDescription className="mt-5 text-[15px] leading-6 text-balance text-[#5c4326] dark:text-[#e9dabf] [@media(max-height:44rem)]:mt-4">
            Bạn đã xác nhận công. Cảm ơn bạn đã đi làm đầy đủ, đúng giờ cả tháng.
          </DialogDescription>

          <DialogClose asChild>
            <Button className="mt-6 h-11 w-full bg-linear-to-b from-[#f0cb88] to-[#d2a04f] text-[15px] font-semibold text-[#3d2408] shadow-[inset_0_1px_0_rgb(255_255_255/0.55),0_2px_6px_rgb(92_48_10/0.25)] hover:brightness-105 focus-visible:border-[#8a5a1c] focus-visible:ring-[#c99a4e]/60 [@media(max-height:44rem)]:mt-5">
              Đóng
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  )
}
