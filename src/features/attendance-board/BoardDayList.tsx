import { useMemo } from 'react'
import { creditNote, screenDayNote, type MonthScreenCalendar } from '@/features/work-calendar/month-screen'
import { formatDayMonth, weekdayShort } from '@/lib/format'
import { EMPLOYMENT_LABEL, displayName } from '@/lib/user-display'
import { cn } from '@/lib/utils'
import {
  SLOT_NAMES,
  dayIndex,
  missingSlots,
  offsiteSlotText,
  slotAdjustedOf,
  slotDeviationOf,
  slotOffsiteOf,
  slotLeaveOf,
  slotOnlineOf,
  slotTimeOf,
  type BoardDay,
  type BoardRow,
} from './attendance-board.types'

/** Cột tên co giãn, 4 cột giờ mỗi cột 52px: vừa "08:05" ở 13px và còn đủ chỗ cho tên ở khổ 360px. */
const GRID = 'grid grid-cols-[minmax(0,1fr)_repeat(4,3.25rem)]'
/** Có ca tối: 6 cột giờ, mỗi cột 44px (vẫn vừa "08:05"), tên còn khoảng 96px ở khổ 360px. */
const GRID_EVENING = 'grid grid-cols-[minmax(0,1fr)_repeat(6,2.75rem)]'
const HEAD = 'flex items-center justify-center border-l text-center'

/** Một mốc giờ: muộn / về sớm tô cam, thiếu mốc thì "--:--" nền cam, không chấm thì chấm xám. */
function Slot({ day, slot, missing }: { day: BoardDay | undefined; slot: number; missing: boolean }) {
  const time = slotTimeOf(day, slot)
  const off = slotDeviationOf(day, slot) > 0
  return (
    <span
      className={cn(
        'relative flex items-center justify-center border-l text-[13px] tabular-nums',
        (slot === 2 || slot === 4) && 'border-l-foreground/20',
        missing && 'bg-amber-500/10',
      )}
    >
      {time ? (
        <span
          className={cn(
            off && 'font-semibold text-amber-600 dark:text-amber-400',
            slotLeaveOf(day, slot) && 'text-muted-foreground underline decoration-dotted underline-offset-4',
          )}
        >
          {time}
        </span>
      ) : slotLeaveOf(day, slot) ? (
        <span className="text-[10px] leading-tight font-medium text-emerald-700 dark:text-emerald-400">Phép</span>
      ) : slotOffsiteOf(day, slot) ? (
        <span
          className={cn(
            'text-[10px] leading-tight font-medium',
            slotOnlineOf(day, slot) ? 'text-sky-700 dark:text-sky-400' : 'text-emerald-700 dark:text-emerald-400',
          )}
        >
          {offsiteSlotText(day, slot)}
        </span>
      ) : missing ? (
        <span className="font-semibold text-amber-600 dark:text-amber-400">--:--</span>
      ) : (
        <span className="size-1 rounded-full bg-muted-foreground/30" />
      )}
      {slotAdjustedOf(day, slot) && <i className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-sky-500" />}
    </span>
  )
}

function rowLabel(name: string, ymd: string, day: BoardDay | undefined, missing: boolean[]): string {
  const slots = SLOT_NAMES.map((slotName, i) => {
    const time = slotTimeOf(day, i)
    if (time && slotLeaveOf(day, i)) return `${slotName} ${time} (ca nghỉ phép, không tính công)`
    if (time) return `${slotName} ${time}${slotDeviationOf(day, i) > 0 ? (i % 2 === 0 ? ' (muộn)' : ' (về sớm)') : ''}`
    if (slotLeaveOf(day, i)) return `${slotName}: nghỉ phép`
    if (slotOffsiteOf(day, i)) return `${slotName}: ${slotOnlineOf(day, i) ? 'làm online 80% lương' : 'ngoài văn phòng'}`
    return missing[i] ? `${slotName}: thiếu` : null
  }).filter(Boolean)
  return [
    `${name} · ${weekdayShort(ymd)} ${formatDayMonth(ymd)}`,
    slots.length ? slots.join(', ') : 'không chấm công',
    ...(day?.creditMonth ? [`${creditNote(day.creditMonth)}, không cộng vào tháng này`] : []),
    'bấm để xem chi tiết',
  ].join(' · ')
}

/**
 * Bảng chấm công trên điện thoại: một ngày, mỗi nhân sự một dòng với đủ 4 mốc (vào / ra ca sáng, vào / ra ca chiều),
 * thêm vào / ra ca tối khi ngày đó có người chấm ca tối,
 * không phải vuốt ngang. Bấm cả dòng để xem chi tiết ngày đó hoặc bổ sung giờ.
 */
export function BoardDayList({
  rows,
  date,
  month,
  calendar,
  today,
  eveningDepartments,
  onSelect,
}: {
  rows: BoardRow[]
  date: string
  /** Tháng đang xem "YYYY-MM". */
  month: string
  /** Lịch ngày nghỉ và Chủ nhật làm bù của tháng (máy chủ bản cũ không có). */
  calendar?: MonthScreenCalendar
  today: string
  /** Bộ phận có ca tối: đang xem nhân sự các bộ phận này thì có cột ca tối. */
  eveningDepartments?: ReadonlySet<string>
  onSelect: (userId: string) => void
}) {
  const items = useMemo(() => rows.map((row) => ({ row, day: dayIndex(row).get(date) })), [rows, date])
  const future = date > today
  const evening = items.some(({ row, day }) => !!day?.evening || (!!row.department && !!eveningDepartments?.has(row.department.id)))
  const grid = evening ? GRID_EVENING : GRID
  const slots = evening ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3]
  const note = screenDayNote(date, month, calendar)

  return (
    <div>
      {note && <p className="border-b bg-primary/[0.04] px-3 py-1.5 text-xs text-muted-foreground">{note}</p>}
      <div className={cn(grid, 'grid-rows-[auto_auto] border-b border-b-foreground/20 bg-muted text-foreground')}>
        <div className="row-span-2 flex items-center px-3 text-sm font-semibold">Nhân sự</div>
        <div className={cn(HEAD, 'col-span-2 border-b py-1 text-xs font-semibold')}>Ca sáng</div>
        <div className={cn(HEAD, 'col-span-2 border-b border-l-foreground/20 py-1 text-xs font-semibold')}>Ca chiều</div>
        {evening && <div className={cn(HEAD, 'col-span-2 border-b border-l-foreground/20 py-1 text-xs font-semibold')}>Ca tối</div>}
        {slots.map((slot) => (
          <div
            key={slot}
            className={cn(HEAD, 'py-0.5 text-[11px] font-medium text-muted-foreground', (slot === 2 || slot === 4) && 'border-l-foreground/20')}
          >
            {slot % 2 === 0 ? 'Vào' : 'Ra'}
          </div>
        ))}
      </div>
      {future ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Chưa tới ngày này.</p>
      ) : (
        <ul>
          {items.map(({ row, day }) => {
            const name = displayName(row.user)
            const missing = day ? missingSlots(day, today) : slots.map(() => false)
            return (
              <li key={row.user.id}>
                <button
                  type="button"
                  onClick={() => onSelect(row.user.id)}
                  aria-label={rowLabel(name, date, day, missing)}
                  className={cn(
                    grid,
                    'min-h-13 w-full border-b text-left transition-colors outline-none active:bg-muted',
                    'focus-visible:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  )}
                >
                  <span className="min-w-0 px-3 py-2">
                    <span className="block text-[13px] leading-tight font-medium break-words">{name}</span>
                    <span className="mt-0.5 block truncate text-[11px] leading-tight text-muted-foreground">
                      {!row.user.isActive && 'Đã khoá · '}
                      {row.employmentType === 'part_time' && `${EMPLOYMENT_LABEL.part_time} · `}
                      {row.attendanceExempt && 'Không bắt buộc chấm · '}
                      {row.department?.name ?? 'Chưa gán bộ phận'}
                    </span>
                    {day?.creditMonth && (
                      <span className="mt-0.5 block text-[11px] leading-tight text-primary">{creditNote(day.creditMonth)}</span>
                    )}
                  </span>
                  {slots.map((slot) => (
                    <span key={slot} className={cn('contents', day?.creditMonth && '[&>span]:opacity-45')}>
                      <Slot day={day} slot={slot} missing={missing[slot]} />
                    </span>
                  ))}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Tóm tắt một ngày của những người đang lọc: bao nhiêu người đã chấm, thiếu mốc, vào muộn. */
export function BoardDaySummary({ rows, date, today }: { rows: BoardRow[]; date: string; today: string }) {
  const stats = useMemo(() => {
    let punched = 0
    let missing = 0
    let late = 0
    for (const row of rows) {
      const day = row.days.find((d) => d.date === date)
      if (!day) continue
      if (day.times.some(Boolean) || day.evening?.times.some(Boolean)) punched += 1
      // Ngày có công tính vào tháng khác (Chủ nhật làm bù) không tính thiếu mốc, vào muộn ở tháng này.
      if (day.creditMonth) continue
      if (day.missingCount > 0) missing += 1
      if (day.lateCount > 0) late += 1
    }
    return { punched, missing, late }
  }, [rows, date])

  if (date > today) return null
  return (
    <p className="text-xs text-muted-foreground tabular-nums">
      <b className="font-semibold text-foreground">{stats.punched}</b>/{rows.length} người có chấm công
      {stats.late > 0 && (
        <>
          {' · '}
          <b className="font-semibold text-amber-600 dark:text-amber-400">{stats.late}</b> vào muộn
        </>
      )}
      {stats.missing > 0 && (
        <>
          {' · '}
          <b className="font-semibold text-amber-600 dark:text-amber-400">{stats.missing}</b> thiếu mốc
        </>
      )}
    </p>
  )
}
