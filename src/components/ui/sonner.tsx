import { type CSSProperties } from 'react'
import { useTheme } from 'next-themes'
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from 'lucide-react'

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === 'dark'

  return (
    <Sonner
      theme={dark ? 'dark' : 'light'}
      className="toaster group"
      position="top-right"
      offset={{ top: 'calc(3.5rem + env(safe-area-inset-top, 0px) + 0.75rem)', right: '1rem' }}
      style={{ '--width': 'min(356px, calc(100vw - 2rem))' } as CSSProperties}
      duration={2800}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      toastOptions={{
        classNames: {
          toast: 'cn-toast',
          success: '!bg-emerald-600 !text-white',
        },
        style: {
          background: dark ? '#27272a' : '#18181b',
          color: '#fafafa',
          border: 'none',
          borderRadius: '12px',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
