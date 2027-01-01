import { useQueryClient } from '@tanstack/react-query'
import { Award, Bell, BellOff, BellRing, Check, CircleCheck, CircleX, ClockPlus, FileClock, FilePen, Loader2, Megaphone, UserRound } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { AlertShift, MissedKind, PendingAlert, PendingReminder } from '@/features/absence-alerts/absence-alerts.types'
import {
  PENDING_ACK_KEY,
  PENDING_NOTICES_KEY,
  useAcknowledgeNotices,
  usePendingNotices,
} from '@/features/absence-alerts/use-pending-notices'
import { announcementPreview } from '@/features/announcements/announcement-format'
import { AnnouncementDialog } from '@/features/announcements/AnnouncementDialog'
import type { MyAnnouncement } from '@/features/announcements/announcements.types'
import {
  ANNOUNCEMENT_ACK_KEY,
  MY_ANNOUNCEMENTS_KEY,
  useMyAnnouncements,
} from '@/features/announcements/use-announcements'
import { useMe } from '@/features/auth/use-auth'
import type { LeaveNotifications } from '@/features/leave-requests/leave-requests.types'
import {
  LEAVE_NOTIFICATIONS_KEY,
  useLeaveNotifications,
  useMarkLeaveResultsSeen,
} from '@/features/leave-requests/use-leave-requests'
import type { OvertimeNotifications } from '@/features/overtime-approvals/overtime-approvals.types'
import {
  OVERTIME_NOTIFICATIONS_KEY,
  useMarkOvertimeResultsSeen,
  useOvertimeNotifications,
} from '@/features/overtime-approvals/use-overtime-approvals'
import { perfectAttendanceListLink, type PerfectAttendanceNotice } from '@/features/perfect-attendance/perfect-attendance.types'
import {
  PERFECT_ATTENDANCE_NOTICES_KEY,
  PERFECT_ATTENDANCE_SEEN_KEY,
  useMarkPerfectAttendanceSeen,
  usePerfectAttendanceNotices,
} from '@/features/perfect-attendance/use-perfect-attendance'
import { getApiErrorMessage } from '@/lib/api-client'
import { formatDateTime, formatMonth } from '@/lib/format'
import { STAFF_ROLES } from '@/lib/user-display'
import { cn } from '@/lib/utils'

const SHIFT: Record<AlertShift, string> = { morning: 'ca sáng', afternoon: 'ca chiều', evening: 'ca tối' }
const ACTION: Record<MissedKind, string> = { check_in: 'check-in', check_out: 'check-out' }
/** Thông báo đẩy mở app với tham số này (BE: NOTICE_URL, resultNotice) để bật sẵn khung thông báo. */
const OPEN_PARAM = 'notifications'
/**
 * Người dùng chạm vào thông báo đẩy (public/push-sw.js): `punch` nhắc của chính mình, `absence` cảnh báo nhân sự, `all` cả hai.
 * Chạm vào thông báo tính là Đã nhận: chuông hiện các việc đó trước rồi tự gửi Đã nhận.
 */
const ACK_PARAM = 'ack'
type AckScope = 'punch' | 'absence' | 'all'
const readAckScope = (value: string | null): AckScope | null =>
  value === 'punch' || value === 'absence' || value === 'all' ? value : null
/**
 * Chạm vào thông báo đẩy của một thông báo quan trọng (BE: announcementNotice): mở toàn bộ nội dung. Khác nhắc chấm công, không
 * tự gửi Đã nhận: người dùng phải kéo đọc hết rồi tự bấm (AnnouncementDialog).
 */
const ANNOUNCEMENT_PARAM = 'announcement'
/** Thao tác của chính chuông: không cần tự làm mới thêm lần nữa sau đó. */
const OWN_MUTATIONS = new Set<unknown>([PENDING_ACK_KEY[0], ANNOUNCEMENT_ACK_KEY[0], 'leave-results-seen', 'overtime-results-seen', PERFECT_ATTENDANCE_SEEN_KEY[0]])

/** "chưa check-in ca sáng" khi còn chấm bù được, "không check-out ca tối" khi đã hết giờ (giống nội dung thông báo đẩy). */
function missedText(i: { kind: MissedKind; shift: AlertShift; open: boolean }) {
  return `${i.open ? 'chưa' : 'không'} ${ACTION[i.kind]} ${SHIFT[i.shift]}`
}

const dueLabel = (i: { kind: MissedKind; due: string }) => `${i.kind === 'check_in' ? 'Giờ vào' : 'Giờ ra'} ${i.due}`

const NO_ACKED: { reminders: PendingReminder[]; alerts: PendingAlert[] } = { reminders: [], alerts: [] }

type LeaveReview = LeaveNotifications['toReview']['items'][number]
type LeaveResult = LeaveNotifications['decided'][number]
type OvertimeReview = OvertimeNotifications['toReview']['items'][number]
type OvertimeResult = OvertimeNotifications['decided'][number]

/**
 * Chuông thông báo ở góc trên, mọi vai trò. Số trên chuông là mọi việc đang chờ người dùng:
 * - Thông báo quan trọng của admin: phải mở, đọc hết và bấm Đã nhận từng cái mới chấm công được. Nhận rồi vẫn lưu ở cuối chuông.
 * - Chấm công của bạn: chưa check-in / quên check-out (nhắc lại mỗi 5 phút tới khi bấm Đã nhận).
 * - Chuyên cần: đầu tháng, bạn đạt chuyên cần tháng trước; admin / quản lý / HR thêm số nhân sự đạt. Hết khi bấm Đã xem.
 * - Đơn của bạn: đơn xin phép vừa được duyệt / bị từ chối, hoặc đơn đã duyệt vừa bị sửa, chưa bấm Đã xem.
 * - Đơn chờ bạn duyệt: hết khi duyệt hoặc từ chối đơn (người duyệt; thay huy hiệu cũ trên menu).
 * - Tăng ca của bạn: kết quả duyệt tăng ca, chưa bấm Đã xem. Tăng ca chờ bạn duyệt: hết khi duyệt hoặc từ chối.
 * - Nhân sự thiếu chấm công: người mình quản lý (HR / admin: người chưa có quản lý), nhắc lại mỗi 10 phút.
 * Tự làm mới mỗi phút, khi có thông báo đẩy mới (service worker báo về) và sau mỗi thao tác thành công (vd vừa chấm công).
 */
export function NotificationBell({ className }: { className?: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { data: punch } = usePendingNotices(true)
  const { data: leave } = useLeaveNotifications()
  const ack = useAcknowledgeNotices()
  const seen = useMarkLeaveResultsSeen()
  const { data: overtime } = useOvertimeNotifications()
  const overtimeSeen = useMarkOvertimeResultsSeen()
  const { data: perfect } = usePerfectAttendanceNotices()
  const perfectSeen = useMarkPerfectAttendanceSeen()
  const { data: announcements } = useMyAnnouncements()
  const [params, setParams] = useSearchParams()
  const [viewing, setViewing] = useState(() => params.get(ANNOUNCEMENT_PARAM))
  const pushedAnnouncement = useRef(params.get(ANNOUNCEMENT_PARAM))
  // Mở app từ thông báo đẩy (service worker tải lại trang với ?notifications=1): bật sẵn khung chuông thông báo.
  const [open, setOpen] = useState(() => params.has(OPEN_PARAM))
  // Chạm vào thông báo đẩy: chờ tải xong việc đang chờ thì tự gửi Đã nhận.
  const autoAck = useRef<AckScope | null>(readAckScope(params.get(ACK_PARAM)))
  // Việc vừa tự nhận: vẫn hiện trong khung (dấu Đã nhận) tới khi đóng khung, để người dùng đọc được thông báo vừa chạm vào.
  const [justAcked, setJustAcked] = useState<{ reminders: PendingReminder[]; alerts: PendingAlert[] }>(NO_ACKED)
  /** Việc đang tự gửi Đã nhận: không bật toast cho chúng (gửi lỗi thì bỏ ra để toast hiện như thường). */
  const autoAcking = useRef(new Set<string>())

  useEffect(() => {
    if (![OPEN_PARAM, ACK_PARAM, ANNOUNCEMENT_PARAM].some((p) => params.has(p))) return
    const next = new URLSearchParams(params)
    next.delete(OPEN_PARAM)
    next.delete(ACK_PARAM)
    next.delete(ANNOUNCEMENT_PARAM)
    setParams(next, { replace: true })
  }, [params, setParams])

  useEffect(() => {
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: PENDING_NOTICES_KEY })
      void queryClient.invalidateQueries({ queryKey: LEAVE_NOTIFICATIONS_KEY })
      void queryClient.invalidateQueries({ queryKey: OVERTIME_NOTIFICATIONS_KEY })
      void queryClient.invalidateQueries({ queryKey: MY_ANNOUNCEMENTS_KEY })
      void queryClient.invalidateQueries({ queryKey: PERFECT_ATTENDANCE_NOTICES_KEY })
    }
    const onMessage = (event: MessageEvent) => {
      if ((event.data as { type?: unknown } | null)?.type === 'vcb-notice') refresh()
    }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    // Chấm công / gửi đơn / duyệt đơn xong thì việc đang chờ có thể đã hết: hỏi lại ngay, không chờ tới phút sau.
    const unsubscribe = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'success' && !OWN_MUTATIONS.has(event.mutation.options.mutationKey?.[0])) {
        refresh()
      }
    })
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onMessage)
      unsubscribe()
    }
  }, [queryClient])

  const ackMutate = ack.mutate
  useEffect(() => {
    const scope = autoAck.current
    if (!scope || !punch) return
    autoAck.current = null
    const ackReminders = scope === 'absence' ? [] : punch.reminders
    const ackAlerts = scope === 'punch' ? [] : punch.alerts
    const ids = [...ackReminders.map((r) => r.id), ...ackAlerts.map((a) => a.id)]
    if (!ids.length) return
    for (const id of ids) autoAcking.current.add(id)
    ackMutate(
      { reminderIds: ackReminders.map((r) => r.id), alertIds: ackAlerts.map((a) => a.id) },
      {
        onSuccess: () => setJustAcked({ reminders: ackReminders, alerts: ackAlerts }),
        onError: (err) => toast.error(getApiErrorMessage(err)),
        onSettled: () => autoAcking.current.clear(),
      },
    )
  }, [punch, ackMutate])

  useEffect(() => {
    const id = pushedAnnouncement.current
    if (!id || !announcements) return
    pushedAnnouncement.current = null
    if (announcements.some((a) => a.id === id)) return
    setViewing(null)
    toast.info('Thông báo này đã được thu hồi')
  }, [announcements])

  const unreadAnnouncements = announcements?.filter((a) => !a.acknowledgedAt) ?? []
  const readAnnouncements = announcements?.filter((a) => a.acknowledgedAt) ?? []
  const reminders = punch?.reminders ?? []
  const alerts = punch?.alerts ?? []
  const ackedReminders = justAcked.reminders.filter((r) => !reminders.some((p) => p.id === r.id))
  const ackedAlerts = justAcked.alerts.filter((a) => !alerts.some((p) => p.id === a.id))
  const results = leave?.decided ?? []
  const reviews = leave?.toReview.items ?? []
  const reviewTotal = leave?.toReview.total ?? 0
  const otResults = overtime?.decided ?? []
  const otReviews = overtime?.toReview.items ?? []
  const otReviewTotal = overtime?.toReview.total ?? 0
  const perfectNotices = perfect ?? []
  const ackable = reminders.length + alerts.length + results.length + otResults.length + perfectNotices.length
  const count = unreadAnnouncements.length + ackable + reviewTotal + otReviewTotal
  const busyIds = new Set([
    ...(ack.isPending ? [...(ack.variables?.reminderIds ?? []), ...(ack.variables?.alertIds ?? [])] : []),
    ...(seen.isPending ? (seen.variables ?? results.map((r) => r.id)) : []),
    ...(overtimeSeen.isPending ? (overtimeSeen.variables ?? otResults.map((r) => r.id)) : []),
    ...(perfectSeen.isPending ? (perfectSeen.variables ?? perfectNotices.map((n) => n.id)) : []),
  ])
  const toasted = useRef(new Set<string>())
  // Đang mở chuông hoặc đang đọc thông báo thì toast che mất nội dung; ở màn chấm công đã có khung nhắc xem thông báo.
  const quietAnnouncements = open || !!viewing || pathname === '/attendance'
  useEffect(() => {
    const live = new Set<string>()
    const once = (id: string, emit: () => void) => {
      live.add(id)
      if (toasted.current.has(id) || autoAcking.current.has(id.slice(id.indexOf(':') + 1))) return
      toasted.current.add(id)
      emit()
    }
    for (const a of announcements ?? []) {
      if (a.acknowledgedAt) continue
      const toastId = `announcement:${a.id}`
      if (quietAnnouncements) {
        live.add(toastId)
        toasted.current.add(toastId)
        toast.dismiss(toastId)
        continue
      }
      once(toastId, () =>
        toast.warning(a.title, {
          id: toastId,
          description: 'Thông báo quan trọng, cần nhận trước khi chấm công',
          duration: 8000,
          action: { label: 'Xem', onClick: () => setViewing(a.id) },
        }),
      )
    }
    for (const r of punch?.reminders ?? []) {
      once(`reminder:${r.id}`, () =>
        toast.warning(`Bạn ${missedText(r)}`, {
          id: `reminder:${r.id}`,
          description: `${dueLabel(r)} · đã nhắc ${r.sentCount} lần`,
          duration: 8000,
          action: {
            label: 'Đã nhận',
            onClick: () => ack.mutate({ reminderIds: [r.id] }, { onError: (err) => toast.error(getApiErrorMessage(err)) }),
          },
          cancel:
            r.open && pathname !== '/attendance' ? { label: 'Chấm công', onClick: () => navigate('/attendance') } : undefined,
        }),
      )
    }
    for (const n of perfect ?? []) {
      const month = formatMonth(n.month).toLowerCase()
      once(`perfect:${n.id}`, () =>
        toast.success(n.kind === 'achieved' ? `Bạn đạt chuyên cần ${month}` : `${n.count} nhân sự đạt chuyên cần ${month}`, {
          id: `perfect:${n.id}`,
          description: n.kind === 'achieved' ? 'Đủ công chuẩn, không quên in/out, không đi muộn' : undefined,
          duration: 8000,
          action: {
            label: 'Đã xem',
            onClick: () => perfectSeen.mutate([n.id], { onError: (err) => toast.error(getApiErrorMessage(err)) }),
          },
        }),
      )
    }
    for (const r of leave?.decided ?? []) {
      const { edited } = r
      if (edited) {
        // Mã có giờ sửa: đơn được sửa lần nữa thì báo lại.
        once(`result:${r.id}:${edited.at}`, () =>
          toast.info(`Đơn ${r.summary} vừa được sửa`, {
            id: `result:${r.id}:${edited.at}`,
            description: edited.by ? `Người sửa: ${edited.by}` : undefined,
            duration: 8000,
            action: {
              label: 'Đã xem',
              onClick: () => seen.mutate([r.id], { onError: (err) => toast.error(getApiErrorMessage(err)) }),
            },
          }),
        )
        continue
      }
      const approved = r.status === 'approved'
      once(`result:${r.id}`, () =>
        (approved ? toast.success : toast.error)(`Đơn ${r.summary} ${approved ? 'đã được duyệt' : 'bị từ chối'}`, {
          id: `result:${r.id}`,
          description: [r.reviewer, !approved && r.reviewNote ? `Lý do: ${r.reviewNote}` : null].filter(Boolean).join(' · ') || undefined,
          duration: 8000,
          action: {
            label: 'Đã xem',
            onClick: () => seen.mutate([r.id], { onError: (err) => toast.error(getApiErrorMessage(err)) }),
          },
        }),
      )
    }
    for (const r of leave?.toReview.items ?? []) {
      once(`review:${r.id}`, () =>
        toast.info(`${r.requester} xin ${r.summary}`, {
          id: `review:${r.id}`,
          description: `Gửi lúc ${formatDateTime(r.createdAt)}`,
          duration: 8000,
          action: { label: 'Duyệt', onClick: () => navigate(r.link) },
        }),
      )
    }
    const reviewTotal = leave?.toReview.total ?? 0
    const shownReviews = leave?.toReview.items.length ?? 0
    if (reviewTotal > shownReviews) {
      once('review:more', () =>
        toast.info(`Còn ${reviewTotal} đơn chờ duyệt`, {
          id: 'review:more',
          duration: 8000,
          action: { label: 'Xem hết', onClick: () => navigate('/leave-requests?status=pending') },
        }),
      )
    }
    for (const r of overtime?.decided ?? []) {
      const approved = r.status === 'approved'
      once(`ot-result:${r.id}`, () =>
        (approved ? toast.success : toast.error)(`Tăng ca ${r.summary.replace(/^tăng ca /, '')} ${approved ? 'đã được duyệt' : 'bị từ chối'}`, {
          id: `ot-result:${r.id}`,
          description: [r.reviewer, !approved && r.reviewNote ? `Lý do: ${r.reviewNote}` : null].filter(Boolean).join(' · ') || undefined,
          duration: 8000,
          action: {
            label: 'Đã xem',
            onClick: () => overtimeSeen.mutate([r.id], { onError: (err) => toast.error(getApiErrorMessage(err)) }),
          },
        }),
      )
    }
    for (const r of overtime?.toReview.items ?? []) {
      once(`ot-review:${r.id}`, () =>
        toast.info(`${r.requester} gửi duyệt ${r.summary}`, {
          id: `ot-review:${r.id}`,
          description: `Gửi lúc ${formatDateTime(r.createdAt)}`,
          duration: 8000,
          action: { label: 'Duyệt', onClick: () => navigate(r.link) },
        }),
      )
    }
    for (const a of punch?.alerts ?? []) {
      once(`alert:${a.id}`, () =>
        toast.warning(`${a.person.name} ${missedText(a)}`, {
          id: `alert:${a.id}`,
          description: `${a.person.department ? `${a.person.department} · ` : ''}${dueLabel(a)}`,
          duration: 8000,
          action: {
            label: 'Đã nhận',
            onClick: () => ack.mutate({ alertIds: [a.id] }, { onError: (err) => toast.error(getApiErrorMessage(err)) }),
          },
        }),
      )
    }
    for (const id of [...toasted.current]) {
      if (!live.has(id)) {
        toasted.current.delete(id)
        toast.dismiss(id)
      }
    }
  }, [announcements, quietAnnouncements, punch, leave, overtime, perfect, pathname, navigate, ack, seen, overtimeSeen, perfectSeen])

  const onError = (err: unknown) => toast.error(getApiErrorMessage(err))
  const acknowledge = (input: { reminderIds?: string[]; alertIds?: string[] }) => ack.mutate(input, { onError })
  const markSeen = (ids?: string[]) => seen.mutate(ids, { onError })
  const markOvertimeSeen = (ids?: string[]) => overtimeSeen.mutate(ids, { onError })
  const markPerfectSeen = (ids?: string[]) => perfectSeen.mutate(ids, { onError })
  const close = () => changeOpen(false)
  function changeOpen(next: boolean) {
    setOpen(next)
    if (!next) setJustAcked(NO_ACKED)
  }
  const shown = count + ackedReminders.length + ackedAlerts.length + readAnnouncements.length
  const view = (id: string) => {
    close()
    setViewing(id)
  }

  return (
    <>
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn('relative rounded-full', className)}
          aria-label={count ? `Thông báo: ${count} việc đang chờ` : 'Thông báo'}
        >
          <Bell className="size-4" />
          {count > 0 && (
            <span
              aria-hidden
              className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-none font-semibold text-white tabular-nums ring-2 ring-background md:-top-0.5 md:-right-0.5"
            >
              {count > 99 ? '99+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={8} className="flex w-[min(24rem,calc(100vw-1rem))] flex-col p-0">
        <div className="flex min-h-12 items-center justify-between gap-2 border-b px-4 py-2">
          <h2 className="text-sm font-semibold">Thông báo</h2>
          {ackable > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-primary pointer-coarse:h-11"
              disabled={ack.isPending || seen.isPending || overtimeSeen.isPending || perfectSeen.isPending}
              onClick={() => {
                if (reminders.length || alerts.length) {
                  acknowledge({ reminderIds: reminders.map((r) => r.id), alertIds: alerts.map((a) => a.id) })
                }
                if (results.length) markSeen()
                if (otResults.length) markOvertimeSeen()
                if (perfectNotices.length) markPerfectSeen()
              }}
            >
              <Check data-icon="inline-start" />
              Đã nhận tất cả
            </Button>
          )}
        </div>
        <div className="max-h-[min(30rem,calc(100dvh-7rem))] overflow-y-auto overscroll-contain">
          {shown === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-muted-foreground">
              <BellOff className="size-5" />
              Không có thông báo nào.
            </div>
          ) : (
            <>
              {unreadAnnouncements.length > 0 && (
                <Section title="Thông báo quan trọng" hint="Xem và bấm Đã nhận từng thông báo mới chấm công được.">
                  {unreadAnnouncements.map((a) => (
                    <AnnouncementRow key={a.id} item={a} onView={() => view(a.id)} />
                  ))}
                </Section>
              )}
              {reminders.length + ackedReminders.length > 0 && (
                <Section title="Chấm công của bạn" hint="Nhắc lại mỗi 5 phút tới khi bạn chấm công hoặc bấm Đã nhận.">
                  {reminders.map((r) => (
                    <ReminderRow key={r.id} item={r} busy={busyIds.has(r.id)} onAck={() => acknowledge({ reminderIds: [r.id] })} onNavigate={close} />
                  ))}
                  {ackedReminders.map((r) => (
                    <ReminderRow key={r.id} item={r} acked onNavigate={close} />
                  ))}
                </Section>
              )}
              {perfectNotices.length > 0 && (
                <Section title="Chuyên cần">
                  {perfectNotices.map((n) => (
                    <PerfectAttendanceRow key={n.id} item={n} busy={busyIds.has(n.id)} onSeen={() => markPerfectSeen([n.id])} onNavigate={close} />
                  ))}
                </Section>
              )}
              {results.length > 0 && (
                <Section title="Đơn xin phép của bạn">
                  {results.map((r) => (
                    <ResultRow key={r.id} item={r} busy={busyIds.has(r.id)} onSeen={() => markSeen([r.id])} />
                  ))}
                </Section>
              )}
              {reviewTotal > 0 && (
                <Section title="Đơn chờ bạn duyệt" hint="Hết khi bạn duyệt hoặc từ chối đơn.">
                  {reviews.map((r) => (
                    <ReviewRow key={r.id} item={r} onNavigate={close} />
                  ))}
                  {reviewTotal > reviews.length && (
                    <li className="px-4 py-3 text-sm">
                      <Link to="/leave-requests?status=pending" onClick={close} className="font-medium text-primary hover:underline">
                        Xem cả {reviewTotal} đơn chờ duyệt
                      </Link>
                    </li>
                  )}
                </Section>
              )}
              {otResults.length > 0 && (
                <Section title="Tăng ca của bạn">
                  {otResults.map((r) => (
                    <OvertimeResultRow key={r.id} item={r} busy={busyIds.has(r.id)} onSeen={() => markOvertimeSeen([r.id])} />
                  ))}
                </Section>
              )}
              {otReviewTotal > 0 && (
                <Section title="Tăng ca chờ bạn duyệt" hint="Hết khi bạn duyệt hoặc từ chối.">
                  {otReviews.map((r) => (
                    <OvertimeReviewRow key={r.id} item={r} onNavigate={close} />
                  ))}
                  {otReviewTotal > otReviews.length && (
                    <li className="px-4 py-3 text-sm">
                      <Link to="/overtime-approvals?status=pending" onClick={close} className="font-medium text-primary hover:underline">
                        Xem cả {otReviewTotal} ngày tăng ca chờ duyệt
                      </Link>
                    </li>
                  )}
                </Section>
              )}
              {alerts.length + ackedAlerts.length > 0 && (
                <Section title="Nhân sự thiếu chấm công" hint="Nhắc lại mỗi 10 phút tới khi bạn bấm Đã nhận hoặc nhân sự chấm công.">
                  {alerts.map((a) => (
                    <AlertRow key={a.id} item={a} busy={busyIds.has(a.id)} onAck={() => acknowledge({ alertIds: [a.id] })} />
                  ))}
                  {ackedAlerts.map((a) => (
                    <AlertRow key={a.id} item={a} acked />
                  ))}
                </Section>
              )}
              {readAnnouncements.length > 0 && (
                <Section title="Thông báo đã nhận">
                  {readAnnouncements.map((a) => (
                    <AnnouncementRow key={a.id} item={a} onView={() => view(a.id)} />
                  ))}
                </Section>
              )}
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
    <AnnouncementDialog id={viewing} onChange={setViewing} />
    </>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="border-b last:border-b-0">
      <div className="px-4 pt-3 pb-1">
        <h3 className="text-xs font-semibold text-muted-foreground uppercase">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <ul className="divide-y">{children}</ul>
    </section>
  )
}

/** Thông báo của admin: chưa nhận thì nút Xem để mở và bấm Đã nhận; nhận rồi thì xem lại được. */
function AnnouncementRow({ item, onView }: { item: MyAnnouncement; onView: () => void }) {
  const unread = !item.acknowledgedAt
  return (
    <Row
      tone={unread ? 'warning' : 'info'}
      icon={<Megaphone className="size-4" />}
      title={<span className={cn('break-words', unread && 'font-medium')}>{item.title}</span>}
      meta={`${item.sender ? `${item.sender} · ` : ''}${formatDateTime(item.createdAt)}${item.editedAt ? ' · đã sửa' : ''}`}
      extra={<p className="line-clamp-2 text-xs break-words">{announcementPreview(item.content)}</p>}
      action={
        <Button
          type="button"
          variant={unread ? 'default' : 'ghost'}
          size="sm"
          className="shrink-0 pointer-coarse:h-11"
          aria-label={`${unread ? 'Xem' : 'Xem lại'}: ${item.title}`}
          onClick={onView}
        >
          {unread ? 'Xem' : 'Xem lại'}
        </Button>
      }
    />
  )
}

function ReminderRow({
  item,
  busy = false,
  acked = false,
  onAck,
  onNavigate,
}: {
  item: PendingReminder
  busy?: boolean
  /** Vừa tự nhận khi chạm vào thông báo đẩy: hiện dấu Đã nhận thay cho nút. */
  acked?: boolean
  onAck?: () => void
  onNavigate: () => void
}) {
  const { pathname } = useLocation()
  const { data: me } = useMe()
  // Trang đơn xin phép chỉ có ở nhân viên / trưởng nhóm (HR cũng được nhắc nhưng gửi đơn ở chỗ khác).
  const canRequest = !!me && STAFF_ROLES.includes(me.role)
  return (
    <Row
      icon={<BellRing className="size-4" />}
      title={<span className="font-medium">Bạn {missedText(item)}</span>}
      meta={`${dueLabel(item)} · đã nhắc ${item.sentCount} lần`}
      extra={
        item.open && pathname !== '/attendance' ? (
          <Link to="/attendance" onClick={onNavigate} className="text-xs font-medium text-primary hover:underline">
            Chấm công ngay
          </Link>
        ) : canRequest && item.kind === 'check_in' && !item.open ? (
          <Link to="/my-leave-requests" onClick={onNavigate} className="text-xs font-medium text-primary hover:underline">
            Gửi đơn xin phép
          </Link>
        ) : null
      }
      action={acked ? <AckedMark /> : <AckButton busy={busy} onClick={onAck} />}
    />
  )
}

/** Đạt chuyên cần tháng trước (của mình), hoặc số nhân sự đạt (admin, quản lý, HR). */
function PerfectAttendanceRow({
  item,
  busy,
  onSeen,
  onNavigate,
}: {
  item: PerfectAttendanceNotice
  busy: boolean
  onSeen: () => void
  onNavigate: () => void
}) {
  const { data: me } = useMe()
  const month = formatMonth(item.month).toLowerCase()
  const own = item.kind === 'achieved'
  // Trang Công của tôi chỉ có ở nhân viên / trưởng nhóm.
  const link = !own ? perfectAttendanceListLink(item.month) : me && STAFF_ROLES.includes(me.role) ? `/my-timesheet?month=${item.month}` : null
  return (
    <Row
      tone="success"
      icon={<Award className="size-4" />}
      title={
        own ? (
          <>
            Bạn <span className="font-medium">đạt chuyên cần</span> {month}
          </>
        ) : (
          <>
            <span className="font-medium">{item.count} nhân sự</span> đạt chuyên cần {month}
          </>
        )
      }
      meta={formatDateTime(item.createdAt)}
      extra={
        <>
          {own && (
            <p className="text-xs">
              Công máy {item.machineWorkdays.toLocaleString('vi-VN')} / {item.standardWorkdays.toLocaleString('vi-VN')} công chuẩn, không
              quên in/out, không đi muộn.
            </p>
          )}
          {link && (
            <Link to={link} onClick={onNavigate} className="text-xs font-medium text-primary hover:underline">
              {own ? 'Xem công tháng' : 'Xem danh sách'}
            </Link>
          )}
        </>
      }
      action={<AckButton label="Đã xem" busy={busy} onClick={onSeen} />}
    />
  )
}

function ResultRow({ item, busy, onSeen }: { item: LeaveResult; busy: boolean; onSeen: () => void }) {
  if (item.edited) {
    return (
      <Row
        tone="info"
        icon={<FilePen className="size-4" />}
        title={
          <>
            Đơn đã duyệt của bạn <span className="font-medium">vừa được sửa</span>: {item.summary}
          </>
        }
        meta={`${item.edited.by ? `${item.edited.by} · ` : ''}${formatDateTime(item.edited.at)}`}
        action={<AckButton label="Đã xem" busy={busy} onClick={onSeen} />}
      />
    )
  }
  const approved = item.status === 'approved'
  return (
    <Row
      tone={approved ? 'success' : 'danger'}
      icon={approved ? <CircleCheck className="size-4" /> : <CircleX className="size-4" />}
      title={
        <>
          Đơn {item.summary} <span className="font-medium">{approved ? 'đã được duyệt' : 'bị từ chối'}</span>
        </>
      }
      meta={`${item.reviewer ? `${item.reviewer} · ` : ''}${formatDateTime(item.reviewedAt)}`}
      extra={!approved && item.reviewNote ? <p className="text-xs">Lý do: {item.reviewNote}</p> : null}
      action={<AckButton label="Đã xem" busy={busy} onClick={onSeen} />}
    />
  )
}

function ReviewRow({ item, onNavigate }: { item: LeaveReview; onNavigate: () => void }) {
  return (
    <Row
      tone="info"
      icon={<FileClock className="size-4" />}
      title={
        <>
          <span className="font-medium">{item.requester}</span> xin {item.summary}
        </>
      }
      meta={`Gửi lúc ${formatDateTime(item.createdAt)}`}
      action={
        <Button asChild variant="outline" size="sm" className="shrink-0 pointer-coarse:h-11">
          <Link to={item.link} onClick={onNavigate}>
            Duyệt
          </Link>
        </Button>
      }
    />
  )
}

function OvertimeResultRow({ item, busy, onSeen }: { item: OvertimeResult; busy: boolean; onSeen: () => void }) {
  const approved = item.status === 'approved'
  return (
    <Row
      tone={approved ? 'success' : 'danger'}
      icon={approved ? <CircleCheck className="size-4" /> : <CircleX className="size-4" />}
      title={
        <>
          Tăng ca {item.summary.replace(/^tăng ca /, '')}{' '}
          <span className="font-medium">{approved ? 'đã được duyệt' : 'bị từ chối, không tính tăng ca'}</span>
        </>
      }
      meta={`${item.reviewer ? `${item.reviewer} · ` : ''}${formatDateTime(item.reviewedAt)}`}
      extra={!approved && item.reviewNote ? <p className="text-xs">Lý do: {item.reviewNote}</p> : null}
      action={<AckButton label="Đã xem" busy={busy} onClick={onSeen} />}
    />
  )
}

function OvertimeReviewRow({ item, onNavigate }: { item: OvertimeReview; onNavigate: () => void }) {
  return (
    <Row
      tone="info"
      icon={<ClockPlus className="size-4" />}
      title={
        <>
          <span className="font-medium">{item.requester}</span> gửi duyệt {item.summary}
        </>
      }
      meta={`Gửi lúc ${formatDateTime(item.createdAt)}`}
      action={
        <Button asChild variant="outline" size="sm" className="shrink-0 pointer-coarse:h-11">
          <Link to={item.link} onClick={onNavigate}>
            Duyệt
          </Link>
        </Button>
      }
    />
  )
}

function AlertRow({ item, busy = false, acked = false, onAck }: { item: PendingAlert; busy?: boolean; acked?: boolean; onAck?: () => void }) {
  return (
    <Row
      icon={<UserRound className="size-4" />}
      title={
        <>
          <span className="font-medium">{item.person.name}</span> {missedText(item)}
        </>
      }
      meta={`${item.person.department ? `${item.person.department} · ` : ''}${dueLabel(item)} · đã báo ${item.notifiedCount} lần`}
      action={acked ? <AckedMark /> : <AckButton busy={busy} onClick={onAck} />}
    />
  )
}

const TONE = {
  warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  danger: 'bg-destructive/10 text-destructive',
  info: 'bg-primary/10 text-primary',
} as const

function Row({
  icon,
  tone = 'warning',
  title,
  meta,
  extra,
  action,
}: {
  icon: ReactNode
  tone?: keyof typeof TONE
  title: ReactNode
  meta: string
  extra?: ReactNode
  action: ReactNode
}) {
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full', TONE[tone])}>{icon}</span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm leading-snug">{title}</p>
        <p className="text-xs text-muted-foreground">{meta}</p>
        {extra}
      </div>
      {action}
    </li>
  )
}

/** Thay cho nút Đã nhận ở việc vừa tự nhận khi chạm vào thông báo đẩy. */
function AckedMark() {
  return (
    <span className="flex h-8 shrink-0 items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
      <Check className="size-3.5" />
      Đã nhận
    </span>
  )
}

function AckButton({ label = 'Đã nhận', busy, onClick }: { label?: string; busy: boolean; onClick?: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" className="shrink-0 pointer-coarse:h-11" disabled={busy} onClick={onClick}>
      {busy ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <Check data-icon="inline-start" />}
      {label}
    </Button>
  )
}
