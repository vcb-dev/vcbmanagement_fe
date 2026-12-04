import { Camera, CameraOff, Eye, Loader2, RotateCcw, ScanFace, SwitchCamera, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { apiClient } from '@/lib/api-client'
import { attachCameraStream, getCameraStream, videoToJpeg } from '@/lib/camera'
import { cn } from '@/lib/utils'

/** Phát hiện chớp mắt bằng cách so độ mở mắt theo thời gian (Laplacian variance vùng mắt từ AI).
 *  Chạy 2 request song song mỗi 120ms: blink thực tế 100–150ms nên nếu chờ response rồi mới sample
 *  tiếp thì khoảng cách thành 250-300ms (fetch + AI) và dễ bỏ sót cú chớp nhanh. */
const BLINK_SAMPLE_MS = 120
const BLINK_ALERT_AFTER_MS = 6000
const BLINK_SAMPLE_WIDTH = 480
const BLINK_SAMPLE_QUALITY = 0.5
/** Tối đa 2 request đang bay cùng lúc — đủ bắt moment mắt đóng mà không spam server. */
const BLINK_MAX_INFLIGHT = 2

/** Đủ nét để nhận mặt và nền văn phòng; ~300–600KB, dưới giới hạn 2MB của server. */
const MAX_WIDTH = 1280
const JPEG_QUALITY = 0.85

type CameraState = 'idle' | 'starting' | 'live' | 'error'
type Facing = 'user' | 'environment'

function cameraErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError') return 'Bạn đã chặn quyền camera. Hãy cho phép camera trên trình duyệt rồi thử lại.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Không tìm thấy camera trên thiết bị này.'
  if (name === 'NotReadableError') return 'Camera đang được ứng dụng khác sử dụng.'
  if (!navigator.mediaDevices?.getUserMedia) return 'Trình duyệt không hỗ trợ camera (cần HTTPS hoặc localhost).'
  return 'Không mở được camera.'
}

export function CameraCapture({
  photo,
  onChange,
  disabled,
  className,
}: {
  photo: Blob | null
  onChange: (photo: Blob | null) => void
  disabled?: boolean
  className?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [state, setState] = useState<CameraState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [facing, setFacing] = useState<Facing>('user')
  const facingRef = useRef<Facing>('user')
  const previewUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  const mirrored = facing === 'user'

  // Blink detection: hint "hãy chớp mắt" khi mở camera, auto capture khi phát hiện blink.
  const [blinkHint, setBlinkHint] = useState<'waiting' | 'hurry' | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    const video = videoRef.current
    if (video) video.srcObject = null
  }

  useEffect(() => stop, [])

  // iOS PWA standalone: khi app quay lại foreground, video hay bị dừng/đen — ép play lại.
  useEffect(() => {
    if (state !== 'live') return
    const replay = () => {
      if (document.visibilityState === 'visible') void videoRef.current?.play().catch(() => {})
    }
    document.addEventListener('visibilitychange', replay)
    return () => document.removeEventListener('visibilitychange', replay)
  }, [state])

  // Detect chớp mắt: mỗi BLINK_SAMPLE_MS gửi 1 frame nhỏ lên BE, track openness. Khi thấy pattern
  // cao → thấp → cao thì tự capture ảnh chất lượng cao. Alert nếu quá BLINK_ALERT_AFTER_MS vẫn chưa thấy.
  useEffect(() => {
    if (state !== 'live' || previewUrl) {
      setBlinkHint(null)
      return
    }
    let cancelled = false
    let inflight = 0
    const history: number[] = []
    const startedAt = Date.now()
    setBlinkHint('waiting')

    const capture = async () => {
      const video = videoRef.current
      if (!video) return
      try {
        const blob = await videoToJpeg(video, MAX_WIDTH, JPEG_QUALITY)
        if (!blob) return
        stop()
        setState('idle')
        setBlinkHint(null)
        onChangeRef.current(blob)
      } catch {
        // ignore
      }
    }

    const consider = async () => {
      // Pattern blink: trong lịch sử gần đây có "khoảnh khắc đóng" (openness thấp bất thường)
      // và sample mới nhất đã mở lại. Dùng drop/rise tuyệt đối thay vì ratio "max" vì baseline
      // trôi theo khoảng cách & ánh sáng, chốt ratio cố định sẽ không trigger khi mặt xa cam.
      if (history.length < 3) return
      const recent = history.slice(-8)
      const latest = recent[recent.length - 1]
      // Tìm điểm thấp nhất KHÔNG PHẢI latest — đó là lúc mắt đóng.
      const closedIdx = recent.slice(0, -1).reduce((best, v, i, arr) => (v < arr[best] ? i : best), 0)
      const closed = recent[closedIdx]
      // Baseline "mắt mở" = cao nhất TRƯỚC moment đóng.
      const before = recent.slice(0, closedIdx + 1)
      const openBefore = before.length ? Math.max(...before) : latest
      const dropRatio = openBefore > 0 ? closed / openBefore : 1
      const riseRatio = closed > 0 ? latest / closed : latest > 3 ? 2 : 1
      const dropAbs = openBefore - closed
      const riseAbs = latest - closed
      // Trigger khi: có drop rõ (giảm > 35% HOẶC delta tuyệt đối > 4) rồi rise (tăng > 40% HOẶC > 3),
      // baseline mắt mở không được quá nhỏ (nhiễu).
      if (openBefore >= 5 && (dropRatio < 0.65 || dropAbs >= 4) && (riseRatio > 1.4 || riseAbs >= 3)) {
        if (!cancelled) await capture()
      }
    }

    const tick = async () => {
      if (cancelled) return
      const video = videoRef.current
      if (!video || !video.videoWidth || inflight >= BLINK_MAX_INFLIGHT) return
      inflight++
      try {
        const sample = await videoToJpeg(video, BLINK_SAMPLE_WIDTH, BLINK_SAMPLE_QUALITY)
        if (sample) {
          const form = new FormData()
          form.append('photo', sample, 'frame.jpg')
          const res = await apiClient.post<{ data: { faces: number; openness: number | null } }>(
            '/attendance/eye-state',
            form,
          )
          const openness = res.data?.data?.openness
          if (typeof openness === 'number' && !cancelled) {
            history.push(openness)
            if (history.length > 16) history.shift()
            await consider()
          }
        }
        if (!cancelled && blinkHint === 'waiting' && Date.now() - startedAt > BLINK_ALERT_AFTER_MS) {
          setBlinkHint('hurry')
        }
      } catch {
        // bỏ qua lỗi lẻ (mất mạng, API chậm) — chu kỳ tới thử lại
      } finally {
        inflight--
      }
    }

    const id = window.setInterval(tick, BLINK_SAMPLE_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, previewUrl])

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const attachAndPlay = async (stream: MediaStream) => {
    const video = videoRef.current
    if (!video) throw new Error('Không tìm thấy khung camera')
    await attachCameraStream(video, stream)
  }

  const start = async (nextFacing = facingRef.current) => {
    if (disabled) return
    setError(null)
    setState('starting')
    stop()
    facingRef.current = nextFacing
    setFacing(nextFacing)
    try {
      const stream = await getCameraStream(nextFacing)
      streamRef.current = stream
      flushSync(() => setState('live'))
      await attachAndPlay(stream)
    } catch (err) {
      stop()
      setError(cameraErrorMessage(err))
      toast.error(cameraErrorMessage(err))
      setState('error')
    }
  }

  const flipCamera = () => {
    void start(facingRef.current === 'user' ? 'environment' : 'user')
  }

  const capture = async () => {
    const video = videoRef.current
    if (!video) return
    try {
      const blob = await videoToJpeg(video, MAX_WIDTH, JPEG_QUALITY)
      if (!blob) {
        setError('Không lấy được ảnh. Hãy chụp lại.')
        toast.error('Không lấy được ảnh. Hãy chụp lại.')
        return
      }
      stop()
      setState('idle')
      onChange(blob)
    } catch {
      setError('Không lấy được ảnh. Hãy chụp lại.')
      toast.error('Không lấy được ảnh. Hãy chụp lại.')
    }
  }

  const clearPhoto = (e?: MouseEvent) => {
    e?.stopPropagation()
    e?.preventDefault()
    onChange(null)
    setError(null)
  }

  return (
    <div
      className={cn(
        'flex min-h-0 min-w-0 flex-col gap-2',
        className,
        state === 'live' &&
          'max-md:fixed max-md:inset-0 max-md:z-50 max-md:bg-black max-md:p-3 max-md:pt-[max(0.75rem,env(safe-area-inset-top))] max-md:pb-[max(1rem,env(safe-area-inset-bottom))]',
      )}
    >
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-xl border bg-zinc-100',
          state === 'live'
            ? 'min-h-0 max-md:flex-1 md:h-80'
            : previewUrl
              ? 'h-auto'
              : 'min-h-44',
        )}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={cn(
            'absolute inset-0 size-full object-contain',
            mirrored && '-scale-x-100',
            !previewUrl && state === 'live' ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
        />
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Ảnh chấm công"
            className={cn(
              'relative mx-auto block h-auto max-h-[min(70dvh,36rem)] w-full object-contain',
              mirrored && '-scale-x-100',
            )}
          />
        ) : (
          <>
            {state === 'live' && (
              <>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="aspect-square h-[72%] max-h-[14rem] w-auto rounded-full border-[3px] border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.32)]" />
                </div>
                {blinkHint && (
                  <div
                    className={cn(
                      'pointer-events-none absolute right-0 bottom-3 left-0 mx-auto flex max-w-[min(90%,22rem)] items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-white shadow-lg',
                      blinkHint === 'hurry' ? 'bg-amber-600/90' : 'bg-black/60',
                    )}
                  >
                    <Eye className="size-4 animate-pulse" />
                    {blinkHint === 'hurry' ? 'Hãy chớp mắt rõ nhìn vào camera' : 'Chớp mắt để tự động chấm công'}
                  </div>
                )}
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="absolute top-2 right-2 size-11 rounded-full bg-black/55 text-white hover:bg-black/70"
                  onClick={flipCamera}
                  aria-label="Đổi camera trước / sau"
                >
                  <SwitchCamera />
                </Button>
              </>
            )}
            {state !== 'live' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
                {state === 'starting' ? (
                  <Loader2 className="size-7 animate-spin text-zinc-500" />
                ) : state === 'error' ? (
                  <CameraOff className="size-7" style={{ color: '#e11d48' }} />
                ) : (
                  <ScanFace className="size-8 text-zinc-500" />
                )}
                {state !== 'starting' && (
                  <span className="text-sm font-medium text-zinc-800">Mở camera để chụp ảnh chấm công</span>
                )}
                <span
                  className="max-w-full text-xs break-words"
                  style={{ color: error || state === 'error' ? '#be123c' : '#71717a' }}
                >
                  {state === 'starting' ? 'Đang mở camera…' : (error ?? 'Chỉ chụp trực tiếp từ camera')}
                </span>
              </div>
            )}
          </>
        )}
        {previewUrl && (
          <>
            <span className="absolute top-2 left-2 rounded-full px-2 py-1 text-[11px] font-medium text-white" style={{ backgroundColor: '#10b981' }}>
              Đã chụp
            </span>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="absolute top-2 right-2 size-11 rounded-full bg-black/55 text-white shadow hover:bg-black/70"
              onClick={clearPhoto}
              disabled={disabled}
              aria-label="Xoá ảnh"
            >
              <X />
            </Button>
          </>
        )}
      </div>

      {previewUrl ? (
        <div className="mt-auto grid shrink-0 grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="h-12 min-h-11" onClick={clearPhoto} disabled={disabled}>
            <Trash2 />
            Xoá ảnh
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-12 min-h-11"
            onClick={() => {
              onChange(null)
              void start()
            }}
            disabled={disabled}
          >
            <RotateCcw />
            Chụp lại
          </Button>
        </div>
      ) : state === 'live' ? (
        <div className="mt-auto grid shrink-0 grid-cols-[1fr_auto] gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-12 min-h-11 text-base max-md:border-white/40 max-md:bg-white/10 max-md:text-white max-md:hover:bg-white/20 max-md:hover:text-white"
            onClick={() => void capture()}
            disabled={disabled}
          >
            <Camera />
            Chụp thủ công
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-12 min-h-11 min-w-[4.5rem] max-md:text-white max-md:hover:bg-white/15 max-md:hover:text-white"
            onClick={() => {
              stop()
              setState('idle')
            }}
          >
            Huỷ
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" className="mt-auto h-12 min-h-11 w-full shrink-0 text-base" onClick={() => void start()} disabled={disabled || state === 'starting'}>
          <ScanFace />
          Mở camera
        </Button>
      )}
    </div>
  )
}
