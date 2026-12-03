import type { CSSProperties } from 'react'
import { useTheme } from 'next-themes'
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from 'lucide-react'

/*
 * Toast dùng cùng bề mặt với popover / menu của hệ thống (nền thẻ, viền, chữ theo token), không còn nền đen.
 * Loại toast chỉ thể hiện qua màu biểu tượng; nút hành động là nút chính (primary), nút phụ là nút secondary.
 *
 * Vị trí: luôn nằm ngay dưới thanh đầu trang (cao 3.5rem + vùng tai thỏ). Sonner dùng `mobileOffset` (mặc định 16px,
 * không tính vùng tai thỏ) cho màn < 600px, nên phải đặt riêng, nếu không toast đè lên giờ / pin của điện thoại
 * khi mở app từ màn hình chính.
 */
const TOP = 'calc(3.5rem + env(safe-area-inset-top, 0px) + 0.5rem)'

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme()

  return (
    <Sonner
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      className="toaster group"
      position="top-right"
      offset={{ top: TOP, right: '1rem' }}
      mobileOffset={{ top: TOP, left: '0.75rem', right: '0.75rem' }}
      duration={2800}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius-xl)',
          // Không tràn màn hình hẹp.
          '--width': 'min(356px, calc(100vw - 2rem))',
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: '!shadow-lg',
          title: '!font-medium',
          description: '!text-muted-foreground',
          actionButton: '!bg-primary !text-primary-foreground hover:!bg-primary/85',
          cancelButton: '!bg-secondary !text-secondary-foreground hover:!bg-muted',
          closeButton: '!bg-popover !text-muted-foreground !border-border hover:!text-foreground',
          success: '[&_[data-icon]]:text-emerald-600 dark:[&_[data-icon]]:text-emerald-400',
          info: '[&_[data-icon]]:text-primary',
          warning: '[&_[data-icon]]:text-amber-600 dark:[&_[data-icon]]:text-amber-400',
          error: '[&_[data-icon]]:text-destructive',
          loading: '[&_[data-icon]]:text-muted-foreground',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
