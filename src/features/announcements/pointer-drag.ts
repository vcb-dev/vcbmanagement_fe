import type { PointerEvent as ReactPointerEvent } from 'react'

/** Di quá chừng này px mới tính là kéo, để bấm bình thường không bị hiểu là kéo. */
const THRESHOLD = 5
/** Kéo tới gần mép trên / dưới vùng cuộn chừng này px thì tự cuộn. */
const EDGE = 36

/** Đánh dấu tay nắm. Chuột kéo được từ cả khối; ngón tay chỉ kéo từ tay nắm, chỗ khác để cuộn trang. */
export const GRIP = { 'data-grip': '' } as const

/**
 * Kéo bằng con trỏ, chạy được cả với ngón tay (kéo thả có sẵn của trình duyệt không chạy ổn trên điện thoại). `onMove` được gọi mỗi
 * khung hình trong lúc kéo để còn tự cuộn khi giữ yên ở mép. Nhấn Esc thì huỷ.
 */
export function startPointerDrag(
  e: ReactPointerEvent<HTMLElement>,
  label: string,
  { onMove, onEnd }: { onMove: (x: number, y: number) => void; onEnd: (dropped: boolean) => void },
) {
  const target = e.target as HTMLElement
  if (e.button !== 0 || target.closest('button') || (e.pointerType !== 'mouse' && !target.closest('[data-grip]'))) return
  const { pointerId, clientX, clientY } = e
  let x = clientX
  let y = clientY
  let ghost: HTMLElement | null = null
  let frame = 0
  // Ô soạn giữ nguyên con trỏ: để nó mất thì Safari cuộn form về đầu ngay khi vừa nhấn, và kéo sẽ thành bôi đen chữ.
  e.currentTarget.addEventListener('mousedown', (ev) => ev.preventDefault(), { once: true })
  e.currentTarget.setPointerCapture(pointerId)

  const loop = () => {
    onMove(x, y)
    frame = requestAnimationFrame(loop)
  }
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    x = ev.clientX
    y = ev.clientY
    if (!ghost) {
      if (Math.hypot(x - clientX, y - clientY) < THRESHOLD) return
      ghost = document.createElement('div')
      ghost.className =
        'pointer-events-none fixed top-0 left-0 z-100 max-w-56 truncate rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground shadow-lg'
      ghost.textContent = label
      document.body.append(ghost)
      loop()
    }
    ghost.style.transform = `translate(${x + 14}px, ${y + 14}px)`
  }
  // Không để kéo chuột thành bôi đen chữ bên dưới.
  const noSelect = (ev: Event) => ev.preventDefault()
  const finish = (dropped: boolean) => {
    document.removeEventListener('selectstart', noSelect)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', key, true)
    cancelAnimationFrame(frame)
    if (!ghost) return
    ghost.remove()
    if (dropped) onMove(x, y)
    onEnd(dropped)
  }
  const up = (ev: PointerEvent) => ev.pointerId === pointerId && finish(true)
  const cancel = (ev: PointerEvent) => ev.pointerId === pointerId && finish(false)
  // Bắt ở window trước hộp thoại, để Esc chỉ huỷ kéo chứ không đóng form.
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape' || !ghost) return
    ev.preventDefault()
    ev.stopPropagation()
    finish(false)
  }
  document.addEventListener('selectstart', noSelect)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', key, true)
}

/** Cuộn `el` khi con trỏ ở sát mép trên / dưới của nó. */
export function scrollAtEdge(el: Element | null, y: number) {
  if (!el) return
  const { top, bottom } = el.getBoundingClientRect()
  if (y < top + EDGE) el.scrollTop -= 8
  else if (y > bottom - EDGE) el.scrollTop += 8
}
