import { AlarmClock, CircleAlert, CircleCheck, CircleX, Hourglass, Loader2, LocateFixed, LogIn, LogOut, MapPin, MapPinOff, PartyPopper, RotateCw, ScanFace, ShieldCheck, ShieldX, Wifi, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PunchBlockedNotice } from '@/features/announcements/PunchBlockedNotice'
import { useMyAnnouncements } from '@/features/announcements/use-announcements'
import { useMe } from '@/features/auth/use-auth'
import type { OvertimeApproval } from '@/features/overtime-approvals/overtime-approvals.types'
import { useMyOvertimeApprovals } from '@/features/overtime-approvals/use-overtime-approvals'
import { getApiErrorMessage } from '@/lib/api-client'
import { formatDuration, formatTime } from '@/lib/format'
import { isManagerRole } from '@/lib/user-display'
import { cn } from '@/lib/utils'
import { type AttendanceSlot, type AttendanceToday, type WorkSchedule } from './attendance.types'
import { AttendanceStatus } from './AttendanceStatus'
import { CameraCapture } from './CameraCapture'
import { scheduleOnDay } from './saturday-hours'
import { useAttendanceToday, usePhotoCheck, usePunch, useRegisterOfficeWifi, useUnregisterOfficeWifi } from './use-attendance'
import { geoVerdict, useGeolocation, type GeoVerdict } from './use-geolocation'

const VN_TZ = 'Asia/Ho_Chi_Minh'

function vnHms(d: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '00'
  return { hour: get('hour'), minute: get('minute'), second: get('second') }
}

/** Đồng hồ hệ thống (VN): neo theo giờ server, chạy bằng performance.now() nên không bị kéo theo khi đổi giờ máy. */
function useSystemNow(serverTime?: string, intervalMs = 1000) {
  const [now, setNow] = useState(() => (serverTime ? new Date(serverTime) : new Date()))
  useEffect(() => {
    const originServer = serverTime ? new Date(serverTime).getTime() : Date.now()
    const originPerf = performance.now()
    const tick = () => setNow(new Date(originServer + (performance.now() - originPerf)))
    tick()
    const id = setInterval(tick, intervalMs)
    return () => clearInterval(id)
  }, [serverTime, intervalMs])
  return now
}

function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

function addMinutes(hhmm: string, delta: number) {
  const total = toMinutes(hhmm) + delta
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function slotTime(schedule: WorkSchedule, slot: AttendanceSlot) {
  if (slot === 'overtime_in' || slot === 'overtime_out') return null
  return {
    morning_in: schedule.morningStart,
    morning_out: schedule.morningEnd,
    afternoon_in: schedule.afternoonStart,
    afternoon_out: schedule.afternoonEnd,
    evening_in: schedule.evening?.start ?? null,
    evening_out: schedule.evening?.end ?? null,
  }[slot]
}

const isInSlot = (slot: AttendanceSlot) => slot.endsWith('_in')

export function ClockCard({ className }: { className?: string }) {
  const { data: me } = useMe()
  const { data, isPending } = useAttendanceToday()
  const now = useSystemNow(data?.serverTime, 15_000)
  const punch = usePunch()
  const photoCheck = usePhotoCheck()
  const registerWifi = useRegisterOfficeWifi()
  const unregisterWifi = useUnregisterOfficeWifi()
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [registerFloor, setRegisterFloor] = useState<'4' | '5' | '6'>('5')
  const [mode, setMode] = useState<'shift' | 'overtime'>('shift')
  const [openCheck, setOpenCheck] = useState<'gps' | 'wifi' | null>(null)
  /** Check-out tăng ca: nhân sự tích xác nhận giờ tăng ca chính xác, chịu trách nhiệm nếu sai. */
  const [overtimeConfirmed, setOvertimeConfirmed] = useState(false)

  // Thông báo quan trọng chưa bấm Đã nhận: BE từ chối chấm công (403) tới khi nhận hết.
  const announcements = useMyAnnouncements()
  const unreadAnnouncements = announcements.data?.filter((a) => !a.acknowledgedAt) ?? []
  const mustRead = unreadAnnouncements.length > 0

  const record = data?.record ?? null
  const nextSlot = data?.nextSlot ?? null
  const nextSlotOpensAt = data?.nextSlotOpensAt ?? null
  const canPickShift = !!data?.canPickShift
  const salesPickShift = !!data?.salesPickShift
  const showShiftPick = canPickShift || salesPickShift
  const canManageWifi = isManagerRole(me?.role)
  const busy = punch.isPending || photoCheck.isPending || registerWifi.isPending || unregisterWifi.isPending
  const photoOk = !!photo && photoCheck.isSuccess
  const fence = data?.geofence ?? null
  const waitingForSlot = mode === 'shift' && !nextSlot && !!nextSlotOpensAt
  const geo = useGeolocation(!!fence && (mode === 'overtime' || !!nextSlot || waitingForSlot || canManageWifi))
  const verdict = fence && geo.state.status !== 'off' ? geoVerdict(fence, geo.state) : null
  const locationOk = !verdict || verdict.allowed
  const wifi = data?.officeWifi
  const assignedFloor = wifi?.assignedFloor ?? me?.officeFloor ?? null
  const clockFloor = assignedFloor === 4 || assignedFloor === 7
  const wifiOk = clockFloor || !wifi?.required || !!wifi.floorMatch
  const face = data?.face
  const faceRequired = !!face?.required
  const faceApproved = face?.profile?.status === 'approved'
  const clock = vnHms(now)
  const nowMinutes = toMinutes(`${clock.hour}:${clock.minute}`)

  const overtime = record?.overtime ?? null
  const overtimeSlot: AttendanceSlot | null = !overtime?.inAt ? 'overtime_in' : !overtime.outAt ? 'overtime_out' : null

  // Livestream, Kinh doanh: trước 13:00 (giờ VN) chấm theo lượt hệ thống. Từ 13:00 mới chọn ca chiều hoặc ca tối.
  const afternoonInAt = record?.afternoon?.inAt
  const afternoonOutAt = record?.afternoon?.outAt
  const eveningInAt = record?.evening?.inAt ?? null
  const eveningOutAt = record?.evening?.outAt ?? null
  const afternoonOpen = !!afternoonInAt && !afternoonOutAt
  const eveningOpen = !!eveningInAt && !eveningOutAt
  const afternoonDone = !!afternoonInAt && !!afternoonOutAt
  const eveningDone = !!eveningInAt && !!eveningOutAt
  const defaultPick: 'afternoon' | 'evening' = afternoonOpen
    ? 'afternoon'
    : eveningOpen
      ? 'evening'
      : afternoonDone && !eveningDone
        ? 'evening'
        : eveningDone && !afternoonDone
          ? 'afternoon'
          : nowMinutes >= toMinutes(salesPickShift && data ? data.schedule.afternoonEnd : '17:45')
            ? 'evening'
            : 'afternoon'
  const [pickedShift, setPickedShift] = useState<'afternoon' | 'evening'>(defaultPick)
  const pickOpen = showShiftPick && nowMinutes >= 13 * 60
  const pickedSlot: AttendanceSlot | null = !pickOpen
    ? nextSlot
    : pickedShift === 'afternoon'
      ? afternoonOutAt
        ? null
        : afternoonInAt || (salesPickShift && nowMinutes >= toMinutes('14:30'))
          ? 'afternoon_out'
          : 'afternoon_in'
      : eveningOutAt
        ? null
        : eveningInAt || (salesPickShift && nowMinutes >= toMinutes('19:00'))
          ? 'evening_out'
          : 'evening_in'
  const punchSlot = mode === 'overtime' ? overtimeSlot : pickedSlot
  const needsOvertimeConfirm = punchSlot === 'overtime_out'
  // Tăng ca hôm nay đã gửi duyệt: hiện trạng thái duyệt sau khi check-out tăng ca.
  const approvals = useMyOvertimeApprovals(mode === 'overtime' && !!overtime?.outAt)
  const todayApproval = record ? approvals.data?.find((a) => a.attendanceId === record.id) : undefined
  const submit = () => {
    if (mustRead || !photo || !photoOk || !punchSlot || !locationOk || !wifiOk || (faceRequired && !faceApproved)) return
    if (needsOvertimeConfirm && !overtimeConfirmed) return
    punch.mutate(
      {
        slot: punchSlot,
        photo,
        note: note.trim() || undefined,
        location: geo.state.status === 'ok' ? geo.state.reading : undefined,
        overtimeConfirmed: needsOvertimeConfirm ? overtimeConfirmed : undefined,
      },
      {
        onSuccess: () => {
          setNote('')
          setPhoto(null)
          photoCheck.reset()
          setOvertimeConfirmed(false)
        },
        // Thông báo vừa được gửi lúc đang chấm thì hiện ngay để xem và bấm Đã nhận.
        onError: () => void announcements.refetch(),
      },
    )
  }

  /** Giờ ca của hôm nay: thứ 7 và Chủ nhật làm bù cho thứ 7 thì ca chiều hết lúc giờ về thứ 7. */
  const daySchedule = data ? scheduleOnDay(data.schedule, !!data.saturdayHours) : null
  /** Livestream: giờ tính công trễ 15 phút so với giờ ca, riêng giờ về thứ 7 là đúng giờ đó. */
  const countedAfternoonEnd = daySchedule && (daySchedule === data?.schedule ? addMinutes(daySchedule.afternoonEnd, 15) : daySchedule.afternoonEnd)
  const target = daySchedule && mode === 'shift' && pickedSlot ? slotTime(daySchedule, pickedSlot) : null
  const lateNow = target && pickedSlot && isInSlot(pickedSlot) ? Math.max(0, nowMinutes - toMinutes(target)) : 0
  const finished = mode === 'overtime' ? !overtimeSlot : pickOpen ? afternoonDone && eveningDone : !nextSlot
  const blocked =
    isPending ||
    busy ||
    mustRead ||
    !photoOk ||
    !punchSlot ||
    !locationOk ||
    !wifiOk ||
    (faceRequired && !faceApproved) ||
    (needsOvertimeConfirm && !overtimeConfirmed)

  return (
    <Card className={cn('relative w-full min-w-0 gap-0 p-0', className)}>
      <div className="flex min-w-0 flex-col gap-3 p-3 md:gap-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full bg-muted p-1">
              <ModeButton active={mode === 'shift'} onClick={() => setMode('shift')}>
                Ca làm
              </ModeButton>
              <ModeButton active={mode === 'overtime'} onClick={() => setMode('overtime')}>
                Tăng ca
              </ModeButton>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {verdict && (
              <CheckIconButton
                label="Vị trí"
                open={openCheck === 'gps'}
                tone={verdict.tone}
                icon={verdict.tone === 'ok' ? MapPin : verdict.tone === 'bad' ? MapPinOff : LocateFixed}
                onClick={() => setOpenCheck(openCheck === 'gps' ? null : 'gps')}
              />
            )}
            {(wifi?.required || canManageWifi) && (
              <CheckIconButton
                label="Wi-Fi"
                open={openCheck === 'wifi'}
                tone={wifi?.required ? (wifiOk ? 'ok' : 'bad') : 'warn'}
                icon={wifi?.required && wifiOk ? Wifi : WifiOff}
                onClick={() => setOpenCheck(openCheck === 'wifi' ? null : 'wifi')}
              />
            )}
          </div>
        </div>
        {showShiftPick && mode === 'shift' && data && daySchedule && (
          <div className="grid grid-cols-3 gap-2">
            <ShiftPick
              active={!pickOpen}
              disabled={pickOpen}
              hint={pickOpen ? 'Đã qua' : undefined}
              done={!!record?.morning?.inAt && !!record?.morning?.outAt}
              title="Ca sáng"
              lines={[
                ...(canPickShift ? [`Giờ tính công: ${addMinutes(data.schedule.morningStart, 15)}–${addMinutes(data.schedule.morningEnd, 15)}`] : []),
                `Giờ làm việc: ${data.schedule.morningStart}–${data.schedule.morningEnd}`,
              ]}
            />
            <ShiftPick
              active={pickOpen && pickedShift === 'afternoon'}
              disabled={!pickOpen}
              hint={!pickOpen ? 'Từ 13:00' : undefined}
              done={afternoonDone}
              title="Ca chiều"
              lines={[
                ...(canPickShift ? [`Giờ tính công: ${addMinutes(daySchedule.afternoonStart, 15)}–${countedAfternoonEnd}`] : []),
                `Giờ làm việc: ${daySchedule.afternoonStart}–${daySchedule.afternoonEnd}`,
              ]}
              onClick={() => setPickedShift('afternoon')}
            />
            <ShiftPick
              active={pickOpen && pickedShift === 'evening'}
              disabled={!pickOpen}
              hint={!pickOpen ? 'Từ 13:00' : undefined}
              done={eveningDone}
              title="Ca tối"
              lines={
                data.schedule.evening
                  ? [
                      ...(canPickShift ? [`Giờ tính công: ${addMinutes(data.schedule.evening.start, 15)}–${addMinutes(data.schedule.evening.end, 15)}`] : []),
                      `Giờ làm việc: ${data.schedule.evening.start}–${data.schedule.evening.end}`,
                    ]
                  : undefined
              }
              onClick={() => setPickedShift('evening')}
            />
          </div>
        )}
        {openCheck === 'gps' && verdict && <LocationBox verdict={verdict} onRetry={geo.retry} />}
        {openCheck === 'wifi' && (wifi?.required || canManageWifi) && (
          <WifiPanel
            wifi={wifi}
            wifiOk={wifiOk}
            assignedFloor={assignedFloor}
            canManageWifi={canManageWifi}
            registerFloor={registerFloor}
            setRegisterFloor={setRegisterFloor}
            busy={busy}
            locationOk={locationOk}
            onRegister={() =>
              registerWifi.mutate({
                location: geo.state.status === 'ok' ? geo.state.reading : undefined,
                floor: Number(registerFloor) as 4 | 5 | 6,
              })
            }
            onUnregister={() => unregisterWifi.mutate()}
            registerPending={registerWifi.isPending}
          />
        )}

        {mode === 'shift' && (
        <div className="order-4 space-y-2 text-sm">
          <div className="flex items-start justify-between gap-3">
            <span className="whitespace-nowrap text-muted-foreground">Trạng thái</span>
            {data && <AttendanceStatus record={record} live hideLate />}
          </div>
          {record && (
            <div className="flex items-start justify-between gap-3">
              <span className="shrink-0 text-muted-foreground">Đi muộn hôm nay</span>
              {record.lateMinutes > 0 ? (
                <span className="min-w-0 text-right font-medium text-amber-600 tabular-nums dark:text-amber-400">
                  {formatDuration(record.lateMinutes)}
                  {record.lateCount > 1 && (
                    <span className="block font-normal text-muted-foreground">
                      {[
                        record.morning.lateMinutes ? `sáng ${formatDuration(record.morning.lateMinutes)}` : null,
                        record.afternoon.lateMinutes ? `chiều ${formatDuration(record.afternoon.lateMinutes)}` : null,
                        record.evening?.lateMinutes ? `tối ${formatDuration(record.evening.lateMinutes)}` : null,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  )}
                </span>
              ) : (
                <span className="font-medium text-emerald-600 dark:text-emerald-400">Không</span>
              )}
            </div>
          )}
        </div>
        )}

        <div className="order-2 space-y-3">
        <PunchBlockedNotice unread={unreadAnnouncements} />
        {data && mode === 'shift' && !pickedSlot && !finished && pickOpen ? (
          <div className="rounded-xl border bg-muted/40 p-4 text-sm">
            Đã chấm xong ca {pickedShift === 'afternoon' ? 'chiều' : 'tối'}. Chuyển sang ca {pickedShift === 'afternoon' ? 'tối' : 'chiều'} để chấm tiếp.
          </div>
        ) : data && mode === 'shift' && !nextSlot && !pickOpen && nextSlotOpensAt ? (
          <div className="rounded-xl border bg-muted/40 p-4 text-sm">
            {nextSlotOpensAt === '09:30'
              ? `Check-out ca sáng từ ${nextSlotOpensAt}.`
              : `Check-in ca ${nextSlotOpensAt === '06:00' ? 'sáng' : nextSlotOpensAt === '13:00' ? 'chiều' : 'tối'} từ ${nextSlotOpensAt}.`}
          </div>
        ) : data && finished ? (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm">
            <PartyPopper className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <p>
              {mode === 'overtime' ? (
                <>
                  Đã check in và check out tăng ca hôm nay.
                  {todayApproval && <OvertimeApprovalStatus approval={todayApproval} />}
                </>
              ) : (
                <>
                  Bạn đã chấm công đủ ca hôm nay. <span className="text-muted-foreground">Còn tăng ca thì chuyển sang mục Tăng ca.</span>
                </>
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-medium">Chụp ảnh xác nhận</span>
              {punchSlot && (
                <span className="text-xs text-muted-foreground">{isInSlot(punchSlot) ? 'Check in' : 'Check out'}</span>
              )}
            </div>
            {faceRequired && !faceApproved && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 p-2 text-sm">
                <ScanFace className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {face?.profile?.status === 'pending'
                      ? 'Khuôn mặt đang chờ quản lý duyệt'
                      : face?.profile?.status === 'rejected'
                        ? 'Đăng ký khuôn mặt bị từ chối'
                        : 'Chưa đăng ký khuôn mặt'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {face?.profile?.rejectReason ?? 'Hãy đăng ký khuôn mặt trước khi chấm công.'}
                  </p>
                  <Button asChild variant="link" className="h-auto px-0 text-xs">
                    <Link to="/face">Mở đăng ký khuôn mặt</Link>
                  </Button>
                </div>
              </div>
            )}
            <div className="flex flex-col gap-3">
            <CameraCapture
              photo={photo}
              onChange={(blob) => {
                punch.reset()
                setPhoto(blob)
                if (blob) photoCheck.mutate(blob)
                else photoCheck.reset()
              }}
              disabled={isPending || busy}
            />
            <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3">
            {photo && <PhotoCheckBox check={photoCheck} />}
            {punch.isError && (
              <div
                className="flex items-start gap-2 rounded-xl border p-3 text-sm"
                style={{ backgroundColor: '#fff1f2', borderColor: '#fecdd3', color: '#9f1239' }}
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <p className="min-w-0 break-words">{getApiErrorMessage(punch.error)}</p>
              </div>
            )}
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú (không bắt buộc)"
              maxLength={255}
              disabled={isPending || busy}
              className="h-11 text-base md:h-9 md:pointer-fine:text-sm"
            />
            {needsOvertimeConfirm && overtime?.inAt && (
              <OvertimeConfirmBox
                inAt={overtime.inAt}
                workedMinutes={Math.max(0, Math.round((now.getTime() - new Date(overtime.inAt).getTime()) / 60_000))}
                checked={overtimeConfirmed}
                onChange={setOvertimeConfirmed}
                disabled={isPending || busy}
              />
            )}
            {lateNow > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                <AlarmClock className="size-3.5" />
                Chấm bây giờ sẽ tính đi muộn {formatDuration(lateNow)}
              </p>
            )}
            </div>
            <Button
              size="lg"
              onClick={submit}
              disabled={blocked}
              title={
                mustRead
                  ? 'Cần nhận hết thông báo quan trọng trước khi chấm công'
                  : needsOvertimeConfirm && !overtimeConfirmed
                  ? 'Tích xác nhận giờ tăng ca trước khi check-out'
                  : faceRequired && !faceApproved
                  ? 'Cần đăng ký khuôn mặt và được duyệt'
                  : !wifiOk
                    ? 'Cần Wi‑Fi đúng tầng để chấm công'
                    : !locationOk
                      ? 'Bạn cần ở công ty để chấm công'
                      : photoOk
                        ? undefined
                        : 'Cần ảnh hợp lệ trước khi chấm công'
              }
              className="h-12 min-h-11 w-full bg-clip-border text-base text-white disabled:opacity-100"
              style={{
                backgroundColor: blocked ? '#c7d2fe' : mode === 'overtime' ? '#6d28d9' : punchSlot && !isInSlot(punchSlot) ? '#e11d48' : '#4f46e5',
                color: '#fff',
              }}
            >
              {busy ? <Loader2 className="animate-spin" /> : punchSlot && !isInSlot(punchSlot) ? <LogOut /> : <LogIn />}
              {photoCheck.isPending
                ? 'Đang kiểm tra ảnh…'
                : punch.isPending
                  ? 'Đang chấm công…'
                  : punchSlot && !isInSlot(punchSlot)
                    ? 'Check out'
                    : 'Check in'}
            </Button>
            </div>
            </div>
            {(mustRead || !photoOk || !locationOk || !wifiOk || (faceRequired && !faceApproved) || (needsOvertimeConfirm && !overtimeConfirmed)) && (
              <p className="text-center text-xs text-zinc-500">
                {mustRead
                  ? 'Nhận hết thông báo quan trọng mới chấm công được'
                  : needsOvertimeConfirm && !overtimeConfirmed && photoOk && locationOk && wifiOk && !(faceRequired && !faceApproved)
                  ? 'Tích ô xác nhận giờ tăng ca mới check-out được'
                  : faceRequired && !faceApproved
                  ? 'Cần khuôn mặt đã duyệt mới chấm công được'
                  : !wifiOk
                    ? 'Cần Wi‑Fi đúng tầng mới chấm công được'
                    : !locationOk
                      ? 'Cần ở trong khu vực công ty mới chấm công được'
                      : photoCheck.isError
                        ? 'Ảnh chưa đạt — chụp lại để chấm công'
                        : 'Chụp ảnh hợp lệ xong mới chấm công được'}
              </p>
            )}
          </div>
        )}
        </div>
      </div>
    </Card>
  )
}

const VERDICT_STYLE: Record<GeoVerdict['tone'], { box: string; icon: typeof MapPin }> = {
  ok: { box: 'border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]', icon: MapPin },
  warn: { box: 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]', icon: LocateFixed },
  bad: { box: 'border-[#fecdd3] bg-[#fff1f2] text-[#be123c]', icon: MapPinOff },
  pending: { box: 'border-zinc-200 bg-zinc-50 text-zinc-500', icon: LocateFixed },
}

function LocationBox({ verdict, onRetry }: { verdict: GeoVerdict; onRetry: () => void }) {
  const { box, icon: Icon } = VERDICT_STYLE[verdict.tone]
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border p-3 text-sm', box)}>
      {verdict.tone === 'pending' ? (
        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />
      ) : (
        <Icon className="mt-0.5 size-4 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-medium">{verdict.title}</p>
        {verdict.detail && <p className="text-xs text-muted-foreground">{verdict.detail}</p>}
      </div>
      {verdict.canRetry && (
        <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" onClick={onRetry} aria-label="Định vị lại">
          <RotateCw />
        </Button>
      )}
    </div>
  )
}

function PhotoCheckBox({ check }: { check: ReturnType<typeof usePhotoCheck> }) {
  if (check.isPending) {
    return (
      <div className="flex items-center gap-2 rounded-xl border bg-muted/40 p-3 text-sm text-muted-foreground">
        <Loader2 className="size-4 shrink-0 animate-spin" />
        Đang kiểm tra ngày giờ, khuôn mặt, nền văn phòng và ảnh thật…
      </div>
    )
  }
  if (check.isError) {
    return (
      <div
        className="flex items-start gap-2 rounded-xl border p-3 text-sm"
        style={{ backgroundColor: '#fff1f2', borderColor: '#fecdd3', color: '#9f1239' }}
      >
        <ShieldX className="mt-0.5 size-4 shrink-0" />
        <div className="min-w-0">
          <p className="font-medium">Ảnh chưa đủ điều kiện chấm công</p>
          <p className="mt-1 text-xs leading-5 break-words" style={{ color: '#881337' }}>
            {getApiErrorMessage(check.error) || 'Không kiểm tra được ảnh. Hãy chụp lại.'}
          </p>
        </div>
      </div>
    )
  }
  if (check.isSuccess) {
    const { screenTime, screenDate, faceScore, sceneScore, floorNote, replayScore } = check.data
    return (
      <div
        className="flex items-start gap-2 rounded-xl border p-3 text-sm"
        style={{ backgroundColor: '#ecfdf5', borderColor: '#a7f3d0', color: '#047857' }}
      >
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        <div className="min-w-0">
          <p className="font-medium">Ảnh hợp lệ</p>
          <p className="mt-1 text-xs leading-5 break-words" style={{ color: '#3f3f46' }}>
            Giờ {screenTime ?? '—'} · ngày {screenDate ?? '—'} khớp hệ thống
            {faceScore != null && ` · khuôn mặt khớp đã đăng ký (${Math.round(faceScore * 100)}%)`}
            {sceneScore != null &&
              (floorNote === 'tầng 4' || floorNote === 'tầng 7'
                ? ` · đồng hồ tường ${floorNote} (${Math.round(sceneScore * 100)}%)`
                : ` · nền văn phòng ${floorNote ?? 'tầng 5–6'} (${Math.round(sceneScore * 100)}%)`)}
            {replayScore != null && ` · không phải giơ màn hình (điểm ${Math.round(replayScore * 100)}%)`}
          </p>
        </div>
      </div>
    )
  }
  return null
}

/** Trước khi check-out tăng ca: tóm tắt giờ tăng ca và ô cam kết (chưa tích thì không check-out được). */
function OvertimeConfirmBox({
  inAt,
  workedMinutes,
  checked,
  onChange,
  disabled,
}: {
  inAt: string
  workedMinutes: number
  checked: boolean
  onChange: (checked: boolean) => void
  disabled: boolean
}) {
  return (
    <div className="space-y-2 rounded-xl border border-violet-500/25 bg-violet-500/5 p-3 text-sm">
      <p>
        Vào tăng ca lúc <span className="font-medium tabular-nums">{formatTime(inAt)}</span>, đến giờ là{' '}
        <span className="font-medium tabular-nums">{formatDuration(workedMinutes)}</span>.
        <span className="block text-xs text-muted-foreground">
          Sau khi check-out, ảnh check-in / check-out tăng ca được gửi người quản lý duyệt. Chỉ tính tăng ca khi được duyệt.
        </span>
      </p>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
          className="mt-0.5 size-5 shrink-0 accent-violet-700 md:size-4"
        />
        <span className="font-medium">
          Tôi xác nhận thời gian làm tăng ca là chính xác và cam kết chịu trách nhiệm nếu có sai sót.
        </span>
      </label>
    </div>
  )
}

/** Trạng thái duyệt tăng ca hôm nay, hiện dưới dòng "Đã check in và check out tăng ca". */
function OvertimeApprovalStatus({ approval }: { approval: OvertimeApproval }) {
  if (approval.status === 'pending') {
    return (
      <span className="mt-1 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
        <Hourglass className="size-3.5 shrink-0" />
        Đang chờ {approval.approver && approval.routedTo !== 'manager' ? approval.approver.name : 'quản lý'} duyệt. Chỉ tính tăng ca
        khi được duyệt.
      </span>
    )
  }
  if (approval.status === 'approved') {
    return (
      <span className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
        <CircleCheck className="size-3.5 shrink-0" />
        Đã được duyệt{approval.reviewedBy ? ` bởi ${approval.reviewedBy.name}` : ''}, tính {approval.overtime.hours.toLocaleString('vi-VN')}{' '}
        giờ tăng ca.
      </span>
    )
  }
  return (
    <span className="mt-1 flex items-start gap-1.5 text-xs text-rose-700 dark:text-rose-400">
      <CircleX className="mt-px size-3.5 shrink-0" />
      <span>
        Bị từ chối{approval.reviewedBy ? ` bởi ${approval.reviewedBy.name}` : ''}, không tính tăng ca.
        {approval.reviewNote && ` Lý do: ${approval.reviewNote}`}
      </span>
    </span>
  )
}

function ShiftPick({
  active,
  done,
  disabled = false,
  hint,
  title,
  time,
  lines,
  onClick,
}: {
  active: boolean
  done: boolean
  disabled?: boolean
  hint?: string
  title: string
  time?: string
  lines?: string[]
  onClick?: () => void
}) {
  const mark = done ? 'Đã xong' : disabled ? hint : null
  const body = (
    <>
      <span className="flex w-full items-center justify-between gap-2 text-sm font-semibold">
        {title}
        {mark && (
          <span className={cn('text-[11px] font-medium', done ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground')}>
            {mark}
          </span>
        )}
      </span>
      {lines ? (
        lines.map((line) => (
          <span key={line} className={cn('text-[11px] leading-tight tabular-nums', active ? 'text-primary/80' : 'text-muted-foreground')}>
            {line}
          </span>
        ))
      ) : (
        time && (
          <span className={cn('text-xs tabular-nums', active ? 'text-primary/80' : 'text-muted-foreground')}>{time}</span>
        )
      )}
    </>
  )
  const className = cn(
    'flex min-h-14 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left',
    active
      ? 'border-primary bg-primary/10 text-primary shadow-sm'
      : 'border-border bg-background text-foreground',
  )
  if (disabled) {
    return (
      <div aria-disabled="true" className={cn(className, 'border-dashed bg-muted/40 text-muted-foreground')}>
        {body}
      </div>
    )
  }
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn(className, !active && 'hover:bg-muted/40')}>
      {body}
    </button>
  )
}

function ModeButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('rounded-full px-3 py-1.5 text-sm font-medium', active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground')}
    >
      {children}
    </button>
  )
}

function CheckIconButton({
  label,
  open,
  tone,
  icon: Icon,
  onClick,
}: {
  label: string
  open: boolean
  tone: GeoVerdict['tone']
  icon: typeof MapPin
  onClick: () => void
}) {
  const toneClass = {
    ok: 'border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]',
    warn: 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]',
    bad: 'border-[#fecdd3] bg-[#fff1f2] text-[#be123c]',
    pending: 'border-zinc-200 bg-zinc-50 text-zinc-500',
  }[tone]
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      title={label}
      onClick={onClick}
      className={cn('flex size-10 items-center justify-center rounded-full border', toneClass)}
    >
      {tone === 'pending' ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
    </button>
  )
}

function WifiPanel({
  wifi,
  wifiOk,
  assignedFloor,
  canManageWifi,
  registerFloor,
  setRegisterFloor,
  busy,
  locationOk,
  onRegister,
  onUnregister,
  registerPending,
}: {
  wifi: AttendanceToday['officeWifi']
  wifiOk: boolean
  assignedFloor: 4 | 5 | 6 | 7 | null
  canManageWifi: boolean
  registerFloor: '4' | '5' | '6'
  setRegisterFloor: (floor: '4' | '5' | '6') => void
  busy: boolean
  locationOk: boolean
  onRegister: () => void
  onUnregister: () => void
  registerPending: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-xl border p-3 text-sm',
        assignedFloor === 4 || assignedFloor === 7
          ? 'border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]'
          : wifi?.required
            ? wifiOk
              ? 'border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]'
              : 'border-[#fecdd3] bg-[#fff1f2] text-[#be123c]'
            : 'border-amber-500/30 bg-amber-500/5 text-amber-950 dark:text-amber-100',
      )}
    >
      {assignedFloor === 4 || assignedFloor === 7 || (wifi?.required && wifiOk) ? (
        <Wifi className="mt-0.5 size-4 shrink-0" />
      ) : (
        <WifiOff className="mt-0.5 size-4 shrink-0" />
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-medium">
          {assignedFloor === 4 || assignedFloor === 7
            ? `Tầng ${assignedFloor} chấm bằng đồng hồ tường`
            : !wifi?.required
            ? 'Chưa bật lọc Wi‑Fi công ty'
            : wifiOk
              ? `Đang dùng Wi‑Fi ${wifi.wifiFloor ? `tầng ${wifi.wifiFloor}` : 'công ty'}`
              : !assignedFloor && !canManageWifi
                ? 'Chưa được gán tầng chấm công'
                : wifi?.connected &&
                    wifi.wifiFloor &&
                    assignedFloor &&
                    wifi.wifiFloor !== assignedFloor &&
                    !((assignedFloor === 5 || assignedFloor === 6) && (wifi.wifiFloor === 5 || wifi.wifiFloor === 6))
                  ? `Sai tầng: đang ở tầng ${wifi.wifiFloor}`
                  : assignedFloor === 5 || assignedFloor === 6
                    ? 'Chưa nối Wi‑Fi tầng 5 hoặc 6'
                    : 'Chưa kết nối Wi‑Fi đúng tầng'}
        </p>
        <p className="text-xs text-muted-foreground">
          {assignedFloor === 4 || assignedFloor === 7
            ? `Không kiểm tra Wi‑Fi. Ảnh phải có đồng hồ tường tầng ${assignedFloor} phía sau, không dùng đồng hồ tầng kia hay nền tầng 5–6.`
            : !wifi?.required
            ? 'Gán tầng cho nhân sự, rồi ghi nhận Wi‑Fi từng tầng.'
            : wifiOk
              ? canManageWifi
                ? 'Quản lý được chấm ở tầng 4, 5 hoặc 6.'
                : assignedFloor === 5 || assignedFloor === 6
                  ? `Bạn chấm công tầng ${assignedFloor}. Wi‑Fi tầng 5 hoặc 6 đều được.`
                  : `Bạn chấm công tầng ${assignedFloor}.`
              : !assignedFloor && !canManageWifi
                ? 'Liên hệ quản lý gán tầng 4, 5, 6 hoặc 7.'
                : assignedFloor === 5 || assignedFloor === 6
                  ? 'Nối Wi‑Fi tầng 5 hoặc 6 rồi tải lại trang.'
                  : `Nối Wi‑Fi ${assignedFloor ? `tầng ${assignedFloor}` : 'đúng tầng'} rồi tải lại trang.`}
          {assignedFloor !== 4 && assignedFloor !== 7 && wifi?.clientIp ? ` IP: ${wifi.clientIp}.` : ''}
        </p>
        {canManageWifi && (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={registerFloor} onValueChange={(v) => setRegisterFloor(v as '4' | '5' | '6')}>
              <SelectTrigger aria-label="Tầng của Wi‑Fi này" className="h-9 w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="4">Tầng 4</SelectItem>
                <SelectItem value="5">Tầng 5</SelectItem>
                <SelectItem value="6">Tầng 6</SelectItem>
              </SelectContent>
            </Select>
            <Button type="button" size="sm" variant="secondary" className="h-9" disabled={busy || !locationOk} onClick={onRegister}>
              {registerPending ? <Loader2 className="animate-spin" /> : <Wifi />}
              Ghi nhận Wi‑Fi này
            </Button>
            {wifi?.required && wifi.connected && (
              <Button type="button" size="sm" variant="ghost" className="h-9" disabled={busy} onClick={onUnregister}>
                Gỡ IP này
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
