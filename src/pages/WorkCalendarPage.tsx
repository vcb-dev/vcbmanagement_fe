import { Check, Loader2, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { MonthNav } from '@/components/month-nav'
import { PageContainer } from '@/components/page-container'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MonthDayGrid } from '@/features/work-calendar/MonthDayGrid'
import { useSaveWorkCalendar, useWorkCalendar } from '@/features/work-calendar/use-work-calendar'
import {
  OFF_HATCH,
  defaultDraft,
  draftInput,
  draftOf,
  editOf,
  isChanged,
  isDefaultDayOff,
  isDirty,
  isHoliday,
  isOffIn,
  isWorkingSunday,
  makeupLinks,
  makeupTargetError,
  salesStandardOf,
  type CalendarDay,
  type Draft,
  type DraftDay,
  type WorkCalendar,
} from '@/features/work-calendar/work-calendar.types'
import { getApiErrorMessage } from '@/lib/api-client'
import { formatDate, formatDayMonth, formatMonth, shiftMonth, todayYmd, weekdayShort } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Cấu hình trước được tối đa 12 tháng (vd nghỉ Tết). */
const MONTHS_AHEAD = 12

/** Khung có dải tiêu đề, cùng kiểu với "Lịch chấm công" ở Công của tôi. */
const PANEL = 'overflow-hidden rounded-xl bg-card ring-1 ring-foreground/20'
const PANEL_HEAD = 'border-b border-b-foreground/20 px-4 py-3'

const dayName = (day: CalendarDay) => `${weekdayShort(day.date)} ${formatDayMonth(day.date)}`

/** Ngày ở tháng khác thì ghi cả năm. */
const dateIn = (ymd: string, month: string) => (ymd.startsWith(month) ? formatDayMonth(ymd) : formatDate(ymd))

/**
 * Một dòng trong tóm tắt: ngày + nhãn thứ (như lịch Công của tôi) và lý do; bấm để mở khung sửa của ngày đó trên lịch.
 * `tone`: `working` cho Chủ nhật đi làm (nhãn thứ màu xanh). `warn`: chữ màu cảnh báo (Chủ nhật chưa chọn ngày được bù).
 */
function DayRow({
  day,
  text,
  muted,
  warn,
  tone,
  onOpen,
}: {
  day: CalendarDay
  text: string
  muted?: boolean
  warn?: boolean
  tone?: 'working'
  onOpen: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${dayName(day)}: ${text}. Mở để sửa`}
        className="flex w-full items-baseline gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none pointer-coarse:py-2.5"
      >
        <span className="w-10 shrink-0 text-[13px] font-semibold tabular-nums">{formatDayMonth(day.date)}</span>
        <span
          className={cn(
            'w-7 shrink-0 rounded px-1 text-center text-[10px] leading-4 font-semibold',
            tone === 'working'
              ? 'bg-primary/10 text-primary'
              : day.weekday === 0
                ? 'bg-foreground/10 text-foreground'
                : 'bg-muted text-muted-foreground',
          )}
        >
          {weekdayShort(day.date)}
        </span>
        <span
          className={cn(
            'line-clamp-2 min-w-0 flex-1 text-[13px] text-pretty',
            muted && 'text-muted-foreground',
            warn && 'text-amber-700 dark:text-amber-400',
          )}
          title={text}
        >
          {text}
        </span>
      </button>
    </li>
  )
}

/** Một số hạng của phép tính công chuẩn. */
function Term({ value, label, strong }: { value: number; label: string; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <p className={cn('text-2xl leading-8 font-semibold tabular-nums', strong && 'text-primary')}>{value}</p>
      <p className={cn('text-xs leading-4', strong ? 'font-medium text-primary' : 'text-muted-foreground')}>{label}</p>
    </div>
  )
}

const Op = ({ children }: { children: string }) => (
  <span aria-hidden className="text-lg leading-8 text-muted-foreground/70">
    {children}
  </span>
)

function GroupTitle({ title, count }: { title: string; count: number }) {
  return (
    <h3 className="flex items-center justify-between px-0.5 pb-0.5 text-[13px] font-medium">
      {title}
      <span className="text-xs font-normal text-muted-foreground tabular-nums">{count} ngày</span>
    </h3>
  )
}

/** Lịch của một tháng: sửa trong bản nháp, lưu bằng thanh dính đáy khi có thay đổi. */
function CalendarEditor({
  calendar,
  today,
  onDirtyChange,
}: {
  calendar: WorkCalendar
  today: string
  /** Báo trang còn thay đổi chưa lưu, để hỏi trước khi chuyển tháng. */
  onDirtyChange: (dirty: boolean) => void
}) {
  const save = useSaveWorkCalendar(calendar.month)
  /** null = chưa sửa gì, dùng đúng số đang lưu. */
  const [edits, setEdits] = useState<Draft | null>(null)
  const [openDate, setOpenDate] = useState<string | null>(null)
  const draft = useMemo(() => edits ?? draftOf(calendar), [edits, calendar])
  const dirty = isDirty(calendar, draft)
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  // Đóng tab hay tải lại trang khi còn thay đổi chưa lưu thì trình duyệt hỏi lại.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const links = makeupLinks(calendar, draft)
  const offDays = calendar.days.filter((d) => isOffIn(d, editOf(d, draft), links))
  const workingSundays = calendar.days.filter((d) => isWorkingSunday(d, editOf(d, draft)))
  /** Chủ nhật vừa chuyển sang đi làm mà chưa chọn ngày được bù: chưa lưu được. */
  const missingMakeup = workingSundays.filter((d) => !editOf(d, draft).makeupFor && (d.dayOff || !!d.makeupFor))
  /** Lý do không chọn được ngày được bù của Chủ nhật đang đi làm, null khi chọn được (hoặc chưa chọn). */
  const makeupError = (sunday: string) => makeupTargetError(calendar, draft, links, sunday, draft[sunday]?.makeupFor ?? '')
  /** Chủ nhật chọn ngày được bù không hợp lệ (Chủ nhật, ngày lễ, ngày đã có Chủ nhật khác bù): chưa lưu được. */
  const invalidMakeup = workingSundays.filter((d) => makeupError(d.date))
  // Công Chủ nhật làm bù tính vào tháng của ngày được bù: trừ Chủ nhật bù cho tháng khác, cộng Chủ nhật tháng khác bù cho tháng này.
  const standard = calendar.days.length - offDays.length - links.outgoing.length + links.incoming.length
  // Kinh doanh đi làm cả Chủ nhật, được nghỉ 4 ngày bất kỳ: chỉ trừ ngày lễ chính, không trừ ngày nghỉ bù.
  const holidays = offDays.filter((d) => isHoliday(editOf(d, draft))).length
  const salesStandard = salesStandardOf(calendar, holidays)
  const savedSalesStandard = calendar.salesStandardWorkdays ?? salesStandardOf(calendar, calendar.days.filter((d) => d.holiday).length)
  const changed = calendar.days.filter((d) => isChanged(d, draft))
  const atDefault = calendar.days.every((d) => {
    const e = editOf(d, draft)
    return e.dayOff === isDefaultDayOff(d) && !isHoliday(e) && !e.note.trim()
  })

  function update(date: string, patch: Partial<DraftDay>) {
    setEdits((prev) => {
      const base = prev ?? draftOf(calendar)
      return { ...base, [date]: { ...base[date], ...patch } }
    })
  }

  /** Từ tóm tắt bên cạnh: cuộn tới ô của ngày đó rồi mở khung sửa. */
  function openFromList(date: string) {
    document.querySelector(`[data-day="${date}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    setOpenDate(date)
  }

  function submit() {
    const blocked = missingMakeup[0] ?? invalidMakeup[0]
    if (blocked) {
      openFromList(blocked.date)
      return
    }
    setOpenDate(null)
    save.mutate(draftInput(calendar, draft), {
      onSuccess: (saved) => {
        setEdits(null)
        toast.success(`Đã lưu lịch ${formatMonth(saved.month).toLowerCase()}: ${saved.standardWorkdays} công chuẩn`)
      },
      onError: (err) => toast.error(getApiErrorMessage(err)),
    })
  }

  const changeText = changed
    .map((d) => {
      const e = editOf(d, draft)
      const working = isWorkingSunday(d, e)
      const state =
        working && e.makeupFor !== (d.makeupFor ?? '')
          ? e.makeupFor
            ? `làm bù cho ${dateIn(e.makeupFor, calendar.month)}`
            : 'đi làm, chưa chọn ngày bù'
          : e.dayOff !== (d.dayOff && !d.makeupBy)
            ? isHoliday(e)
              ? 'nghỉ lễ'
              : e.dayOff
                ? 'nghỉ'
                : 'đi làm'
            : isHoliday(e) !== !!d.holiday
              ? isHoliday(e)
                ? 'thành ngày lễ'
                : 'bỏ ngày lễ'
              : 'sửa lý do'
      return `${dayName(d)} ${state}`
    })
    .join(' · ')

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <section aria-labelledby="calendar-title" className={PANEL}>
          <div className={cn(PANEL_HEAD, 'flex flex-wrap items-end justify-between gap-x-4 gap-y-2')}>
            <div className="min-w-0">
              <h2 id="calendar-title" className="text-base font-semibold">
                Lịch {formatMonth(calendar.month).toLowerCase()}
              </h2>
              <p className="text-[13px] text-muted-foreground">
                Bấm vào một ngày để đổi đi làm hoặc nghỉ. Chủ nhật đi làm là làm bù cho một ngày nghỉ.
              </p>
            </div>
            <ul aria-label="Chú thích" className="flex items-center gap-3.5 text-xs text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <span className="h-3 w-4.5 rounded-[3px] border border-foreground/25 bg-card" aria-hidden /> Đi làm
              </li>
              <li className="flex items-center gap-1.5">
                <span className="h-3 w-4.5 rounded-[3px] border border-foreground/15 bg-muted/70" style={OFF_HATCH} aria-hidden /> Nghỉ
              </li>
              {dirty && (
                <li className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-primary" aria-hidden /> Chưa lưu
                </li>
              )}
            </ul>
          </div>
          <div className="p-2.5 sm:p-3">
            <MonthDayGrid
              month={calendar.month}
              days={calendar.days}
              draft={draft}
              links={links}
              makeupError={makeupError}
              today={today}
              openDate={openDate}
              onOpenDate={setOpenDate}
              onChange={update}
            />
          </div>
        </section>

        <section aria-labelledby="standard-title" className={PANEL}>
          <div className={PANEL_HEAD}>
            <h2 id="standard-title" className="text-base font-semibold">
              Công chuẩn
            </h2>
            <p className="text-[13px] text-muted-foreground">Số ngày đi làm của {formatMonth(calendar.month).toLowerCase()}</p>
          </div>

          <div className="px-4 pt-4 pb-3">
            <p className="sr-only">
              {calendar.days.length} ngày trừ {offDays.length} ngày nghỉ
              {links.outgoing.length > 0 && `, trừ ${links.outgoing.length} Chủ nhật làm bù có công tính vào tháng khác`}
              {links.incoming.length > 0 && `, cộng ${links.incoming.length} Chủ nhật tháng khác làm bù cho tháng này`} bằng {standard} công
              chuẩn
            </p>
            <div aria-hidden className="flex items-start justify-between gap-x-2 text-center">
              <Term value={calendar.days.length} label="ngày" />
              <Op>−</Op>
              <Term value={offDays.length} label="ngày nghỉ" />
              {links.outgoing.length > 0 && (
                <>
                  <Op>−</Op>
                  <Term value={links.outgoing.length} label="bù tháng khác" />
                </>
              )}
              {links.incoming.length > 0 && (
                <>
                  <Op>+</Op>
                  <Term value={links.incoming.length} label="bù từ tháng khác" />
                </>
              )}
              <Op>=</Op>
              <Term value={standard} label="công chuẩn" strong />
            </div>
            {dirty && standard !== calendar.standardWorkdays && (
              <p className="mt-2 text-center text-xs text-muted-foreground tabular-nums">
                Đang lưu {calendar.standardWorkdays} công chuẩn
              </p>
            )}
          </div>

          <div className="border-t border-t-foreground/10 px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[13px] font-medium">Kinh doanh</h3>
              <p className="text-[13px] tabular-nums">
                <span className="text-muted-foreground">
                  {calendar.days.length} − {calendar.salesDaysOff ?? 4} nghỉ{holidays > 0 && ` − ${holidays} lễ`} ={' '}
                </span>
                <b className="font-semibold text-primary">{salesStandard}</b> <span className="text-muted-foreground">công chuẩn</span>
              </p>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Đi làm cả Chủ nhật, được nghỉ {calendar.salesDaysOff ?? 4} ngày bất kỳ (kể cả nghỉ phép). Chỉ trừ ngày lễ chính,
              không trừ ngày nghỉ bù.
              {dirty && salesStandard !== savedSalesStandard && ` Đang lưu ${savedSalesStandard} công chuẩn.`}
            </p>
          </div>

          <div className="space-y-3 border-t border-t-foreground/10 px-2 py-3">
            <section aria-label="Ngày nghỉ">
              <div className="px-2">
                <GroupTitle title="Ngày nghỉ" count={offDays.length} />
              </div>
              {offDays.length === 0 ? (
                <p className="px-2 text-[13px] text-muted-foreground">Tháng này đi làm mọi ngày.</p>
              ) : (
                <ul>
                  {offDays.map((d) => {
                    const e = editOf(d, draft)
                    const note = e.note.trim()
                    const by = links.byTarget.get(d.date)
                    const reason = note || (isDefaultDayOff(d) ? 'Nghỉ mặc định' : 'Chưa ghi lý do')
                    return (
                      <DayRow
                        key={d.date}
                        day={d}
                        text={
                          by
                            ? `Nghỉ bù · CN ${dateIn(by, calendar.month)} làm bù${note ? ` · ${note}` : ''}`
                            : isHoliday(e)
                              ? `Lễ chính · ${reason}`
                              : reason
                        }
                        muted={!note && !isHoliday(e) && !by}
                        onOpen={() => openFromList(d.date)}
                      />
                    )
                  })}
                </ul>
              )}
            </section>

            {workingSundays.length > 0 && (
              <section aria-label="Chủ nhật làm bù">
                <div className="px-2">
                  <GroupTitle title="Chủ nhật làm bù" count={workingSundays.length} />
                </div>
                <ul>
                  {workingSundays.map((d) => {
                    const target = editOf(d, draft).makeupFor
                    const other = !!target && !target.startsWith(calendar.month)
                    const error = makeupError(d.date)
                    return (
                      <DayRow
                        key={d.date}
                        day={d}
                        text={
                          error
                            ? `${weekdayShort(target)} ${dateIn(target, calendar.month)}: ${error}`
                            : target
                              ? `Bù cho ${weekdayShort(target)} ${dateIn(target, calendar.month)}${other ? ` · công tính vào ${formatMonth(target.slice(0, 7)).toLowerCase()}` : ''}`
                              : 'Chưa chọn ngày được bù'
                        }
                        muted={!!target && !error}
                        warn={!target || !!error}
                        tone="working"
                        onOpen={() => openFromList(d.date)}
                      />
                    )
                  })}
                </ul>
              </section>
            )}
          </div>

          <div className="space-y-2 border-t border-t-foreground/20 bg-muted/30 px-4 py-3">
            {!atDefault && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="bg-card pointer-coarse:h-10"
                onClick={() => {
                  setOpenDate(null)
                  setEdits(defaultDraft(calendar))
                }}
              >
                <RotateCcw />
                Đặt lại mặc định cả tháng
              </Button>
            )}
            <p className="text-xs leading-5 text-muted-foreground">
              Dùng ở Chốt công tháng và Công của tôi. Chủ nhật đi làm là làm bù: ngày được bù thành ngày nghỉ bù, công Chủ nhật đó
              tính vào tháng của ngày được bù, đơn xin phép ngày đó tính như ngày thường. Kinh doanh không áp dụng làm bù; đủ công
              chuẩn (tính theo công đi làm, không tính phép, ngày lễ) thì mỗi ca làm Chủ nhật được thêm 0,25 công tăng ca.
            </p>
          </div>
        </section>
      </div>

      {dirty && (
        // Dính đáy màn hình để luôn thấy còn thay đổi chưa lưu, kể cả trên điện thoại khi lịch dài hơn một màn.
        // Nền mờ dần phía sau để nội dung cuộn bên dưới không lộ ra dưới thanh.
        <div className="sticky bottom-0 z-20 -mx-1 bg-linear-to-t from-background from-70% to-transparent pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div
            role="status"
            className="flex flex-col gap-3 rounded-xl bg-card px-4 py-3 shadow-[0_10px_28px_-10px_rgb(0_0_0/0.22)] ring-1 ring-foreground/20 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden />
                <span>
                  Đã đổi {changed.length} ngày, chưa lưu
                  {standard !== calendar.standardWorkdays && (
                    <>
                      {' '}
                      <span className="font-normal whitespace-nowrap text-muted-foreground tabular-nums">
                        · công chuẩn {calendar.standardWorkdays} → <b className="font-semibold text-primary">{standard}</b>
                      </span>
                    </>
                  )}
                  {salesStandard !== savedSalesStandard && (
                    <>
                      {' '}
                      <span className="font-normal whitespace-nowrap text-muted-foreground tabular-nums">
                        · Kinh doanh {savedSalesStandard} → <b className="font-semibold text-primary">{salesStandard}</b>
                      </span>
                    </>
                  )}
                </span>
              </p>
              <p className="truncate pl-4 text-xs text-muted-foreground" title={changeText}>
                {changeText}
              </p>
              {missingMakeup.length > 0 && (
                <p className="mt-0.5 pl-4 text-xs text-amber-700 dark:text-amber-400">
                  Chọn ngày được bù cho Chủ nhật {missingMakeup.map((d) => formatDayMonth(d.date)).join(', ')} trước khi lưu.
                </p>
              )}
              {invalidMakeup.length > 0 && (
                <p className="mt-0.5 pl-4 text-xs text-amber-700 dark:text-amber-400">
                  Chọn lại ngày được bù cho Chủ nhật {invalidMakeup.map((d) => formatDayMonth(d.date)).join(', ')}.
                </p>
              )}
              {calendar.monthEnded && (
                <p className="mt-0.5 pl-4 text-xs text-amber-700 dark:text-amber-400">
                  Tháng đã qua: bản chốt đã xác nhận mà đổi số công sẽ về Chờ xác nhận.
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 sm:flex-none pointer-coarse:h-10"
                disabled={save.isPending}
                onClick={() => {
                  setOpenDate(null)
                  setEdits(null)
                }}
              >
                Bỏ thay đổi
              </Button>
              <Button className="flex-1 sm:flex-none pointer-coarse:h-10" disabled={save.isPending} onClick={submit}>
                {save.isPending ? <Loader2 className="animate-spin" /> : <Check />}
                Lưu lịch
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export function WorkCalendarPage() {
  const today = todayYmd()
  const currentMonth = today.slice(0, 7)
  const [month, setMonth] = useState(currentMonth)
  /** Tháng muốn chuyển tới khi còn thay đổi chưa lưu, chờ xác nhận bỏ. */
  const [pendingMonth, setPendingMonth] = useState<string | null>(null)
  const [dirtyMonth, setDirtyMonth] = useState(false)
  const { data, isPending, isError, error, refetch } = useWorkCalendar(month)

  return (
    <PageContainer>
      <PageHeader
        title="Ngày nghỉ & công chuẩn"
        hideTitleOnPhone
        description="Lịch chung toàn công ty: mặc định Chủ nhật nghỉ, các ngày khác đi làm; Chủ nhật đi làm là làm bù cho một ngày nghỉ (công tính vào tháng của ngày được bù). Công chuẩn của tháng là số ngày đi làm; Kinh doanh là số ngày trong tháng − 4 − ngày lễ chính."
        actions={
          <MonthNav
            month={month}
            max={shiftMonth(currentMonth, MONTHS_AHEAD)}
            onChange={(next) => (dirtyMonth ? setPendingMonth(next) : setMonth(next))}
          />
        }
      />

      {isPending ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <Skeleton className="h-96 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <p className="py-12 text-center text-sm text-destructive">
          {getApiErrorMessage(error)}{' '}
          <button type="button" className="underline" onClick={() => void refetch()}>
            Thử lại
          </button>
        </p>
      ) : (
        <CalendarEditor key={data.month} calendar={data} today={today} onDirtyChange={setDirtyMonth} />
      )}

      <ConfirmDialog
        open={!!pendingMonth}
        title="Bỏ thay đổi chưa lưu?"
        description={`Lịch ${formatMonth(month).toLowerCase()} còn thay đổi chưa lưu. Chuyển tháng sẽ bỏ các thay đổi này.`}
        confirmLabel="Bỏ thay đổi"
        onCancel={() => setPendingMonth(null)}
        onConfirm={() => {
          if (pendingMonth) setMonth(pendingMonth)
          setPendingMonth(null)
          setDirtyMonth(false)
        }}
      />
    </PageContainer>
  )
}
