import { useMemo } from 'react'
import { UserAvatar } from '@/components/layout/nav-user'
import {
  creditNote,
  isScreenDayOff,
  screenDayLabel,
  screenDayNote,
  screenDayTag,
  type MonthScreenCalendar,
} from '@/features/work-calendar/month-screen'
import { formatDayMonth, formatDuration, formatOffsiteSpan, weekdayShort } from '@/lib/format'
import { LINE_BOTTOM, LINE_RIGHT, SOFT_BOTTOM, SOFT_RIGHT } from '@/lib/table-lines'
import { EMPLOYMENT_LABEL, displayName } from '@/lib/user-display'
import { cn } from '@/lib/utils'
import {
  SLOT_NAMES,
  dayIndex,
  hasEvening,
  missingSlots,
  offsiteSlotText,
  slotAdjustedOf,
  slotDeviationOf,
  slotOffsiteOf,
  slotLeaveOf,
  slotOnlineOf,
  slotTimeOf,
  type BoardDay,
  type BoardPerson,
  type BoardRow,
} from './attendance-board.types'

// Tiêu đề canh giữa hai chiều, chữ đậm. Mọi ô header có nền đặc để ô dính trái che được các cột cuộn ngang bên dưới.
const HEAD = 'border-b bg-muted px-2 py-1.5 text-center align-middle text-sm leading-5 font-semibold whitespace-nowrap text-foreground'
/** Hàng tiêu đề thứ hai: Vào / Ra dưới mỗi ngày. */
const SUB_HEAD = 'border-b bg-muted px-0 py-1 text-center text-[11px] leading-4 font-medium whitespace-nowrap text-muted-foreground'
/** Ô ngày nghỉ theo lịch (Chủ nhật, nghỉ bù, nghỉ lễ). Tên giữ từ khi chỉ có Chủ nhật. */
export const SUNDAY = 'bg-muted/50'
/** Ô ngày nghỉ trên header: nền đặc, đậm hơn bg-muted một chút. */
export const SUNDAY_HEAD = 'bg-[color-mix(in_oklab,var(--muted),var(--foreground)_5%)]'
/** Giờ của ngày có công tính vào tháng khác (Chủ nhật làm bù): vẫn hiện nhưng mờ. */
export const OTHER_MONTH = 'opacity-45'

/**
 * Cột tên và bộ phận giữ cố định, phần rộng còn lại dành cho các ô giờ.
 * Điện thoại: cột Nhân sự hẹp lại (128px, không ảnh đại diện, tên xuống dòng) để thấy được vài ngày bên cạnh.
 */
export const PERSON_COL = 'w-32 max-w-32 min-w-32 sm:w-44 sm:max-w-44 sm:min-w-44'
export const DEPARTMENT_COL = 'w-28 max-w-28 min-w-28'
/** Cột Buổi dính ngay sau cột Nhân sự khi cuộn ngang (cột Bộ phận trượt xuống dưới). */
export const SHIFT_COL = 'sticky left-32 w-10 max-w-10 min-w-10 sm:left-44 sm:w-12 sm:max-w-12 sm:min-w-12'
/**
 * Ô giờ không đặt độ rộng cố định để giãn ra khi xem một tuần.
 * Tối thiểu 56px: giờ "08:05" chiếm khoảng 33px, còn chừa khoảng trống để Vào và Ra không dính nhau khi xem cả tháng.
 */
const SLOT_COL = 'min-w-14'
/** Chiều cao một dòng giờ (Sáng, Chiều hoặc Tối), 36px để các giờ xếp chồng không sát nhau. */
const SLOT_HEIGHT = 'h-9'

/** Dòng Tối chỉ có với người có giờ ca tối trong tháng (`hasEvening`). */
const SHIFTS = [
  { label: 'Sáng', slots: [0, 1] },
  { label: 'Chiều', slots: [2, 3] },
  { label: 'Tối', slots: [4, 5] },
] as const

export function PersonCell({
  person,
  rowSpan,
  className,
  onClick,
}: {
  person: BoardPerson
  rowSpan?: number
  className?: string
  onClick: () => void
}) {
  const { user } = person
  return (
    <td
      rowSpan={rowSpan}
      className={cn(PERSON_COL, 'sticky left-0 z-1 border-r border-b bg-card px-2.5 py-1 group-hover/row:bg-muted', className)}
    >
      <button type="button" onClick={onClick} className="group/name flex w-full items-center gap-2 text-left">
        <UserAvatar user={user} className="hidden size-6 shrink-0 rounded-md text-[10px] sm:flex" />
        <span className="min-w-0">
          <span className="block text-[13px] leading-tight font-medium break-words group-hover/name:underline sm:truncate">
            {displayName(user)}
          </span>
          <span className="block truncate text-[11px] leading-tight text-muted-foreground">
            {!user.isActive && 'Đã khoá · '}
            {person.employmentType === 'part_time' && `${EMPLOYMENT_LABEL.part_time} · `}
            {person.attendanceExempt && 'Không bắt buộc chấm · '}
            {/* Màn hẹp không có cột Bộ phận nên hiện bộ phận thay cho email. */}
            <span className="md:hidden">{person.department?.name ?? 'Chưa gán bộ phận'}</span>
            <span className="hidden md:inline">{user.email}</span>
          </span>
        </span>
      </button>
    </td>
  )
}

export function DepartmentCell({ person, rowSpan, className }: { person: BoardPerson; rowSpan?: number; className?: string }) {
  return (
    <td
      rowSpan={rowSpan}
      className={cn(
        DEPARTMENT_COL,
        'hidden truncate border-r border-b px-2 py-1 text-center text-[11px] whitespace-nowrap text-muted-foreground md:table-cell',
        className,
      )}
    >
      {person.department?.name ?? 'Chưa gán bộ phận'}
    </td>
  )
}

/** Giờ chấm trong ca nghỉ phép: vẫn hiện nhưng mờ, gạch chân chấm để biết không tính công. */
const LEAVE_TIME = 'text-muted-foreground underline decoration-dotted underline-offset-4'

function deviationText(slot: number, minutes: number): string {
  return `${slot % 2 === 0 ? 'muộn' : 'về sớm'} ${formatDuration(minutes)}`
}

function slotTitle(name: string, ymd: string, slot: number, day: BoardDay | undefined, missing: boolean, isToday: boolean) {
  const parts = [`${name} · ${weekdayShort(ymd)} ${formatDayMonth(ymd)}`]
  const time = slotTimeOf(day, slot)
  const deviation = slotDeviationOf(day, slot)
  if (time) {
    parts.push(`${SLOT_NAMES[slot]} ${time}`)
    if (slotLeaveOf(day, slot)) parts.push('ca nghỉ phép theo đơn: chỉ tính công phép, giờ này không tính công')
    if (deviation > 0) parts.push(deviationText(slot, deviation))
    if (slotAdjustedOf(day, slot)) parts.push('quản lý đã bổ sung')
  } else if (slotLeaveOf(day, slot)) {
    parts.push(`${SLOT_NAMES[slot]}: nghỉ phép theo đơn`)
  } else if (slotOffsiteOf(day, slot)) {
    parts.push(
      slotOnlineOf(day, slot)
        ? `${SLOT_NAMES[slot]}: làm online 80% lương theo đơn (không vào công máy)`
        : `${SLOT_NAMES[slot]}: làm ngoài văn phòng theo đơn ${formatOffsiteSpan(day!.offsite!.from, day!.offsite!.to)}`,
    )
  } else if (missing) {
    parts.push(`thiếu giờ ${SLOT_NAMES[slot].toLowerCase()}`)
  } else {
    parts.push(`${SLOT_NAMES[slot]}: ${isToday ? 'chưa chấm' : 'không có dữ liệu'}`)
  }
  if (day?.creditMonth) parts.push(`${creditNote(day.creditMonth)}, không cộng vào tháng này`)
  parts.push('bấm để xem chi tiết')
  return parts.join(' · ')
}

/** Một ô giờ: giờ của một lượt (vào hoặc ra) của một buổi trong ngày. */
function SlotCell({
  name,
  ymd,
  slot,
  day,
  last,
  today,
  off: sunday,
  onClick,
}: {
  name: string
  ymd: string
  slot: number
  day: BoardDay | undefined
  /** Dòng cuối của nhân sự (kẻ đậm). */
  last: boolean
  today: string
  /** Ngày nghỉ theo lịch: tô nền. */
  off: boolean
  onClick: () => void
}) {
  const border = cn(slot % 2 === 0 ? SOFT_RIGHT : LINE_RIGHT, last ? LINE_BOTTOM : SOFT_BOTTOM)
  if (ymd > today) return <td className={cn(SLOT_COL, SLOT_HEIGHT, border, sunday && SUNDAY)} />

  const time = slotTimeOf(day, slot)
  const missing = !!day && missingSlots(day, today)[slot]
  const off = slotDeviationOf(day, slot) > 0
  const title = slotTitle(name, ymd, slot, day, missing, ymd === today)
  return (
    <td className={cn(SLOT_COL, SLOT_HEIGHT, 'p-0', border, sunday && SUNDAY, missing && 'bg-amber-500/10')}>
      <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={title}
        className={cn(
          'relative flex size-full items-center justify-center px-2 text-[13px] leading-none tabular-nums outline-none hover:bg-primary/5 hover:ring-1 hover:ring-primary hover:ring-inset focus-visible:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          day?.creditMonth && OTHER_MONTH,
        )}
      >
        {time ? (
          <span className={cn(off && 'font-semibold text-amber-600 dark:text-amber-400', slotLeaveOf(day, slot) && LEAVE_TIME)}>{time}</span>
        ) : slotLeaveOf(day, slot) ? (
          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Phép</span>
        ) : slotOffsiteOf(day, slot) ? (
          <span
            className={cn(
              'text-[11px] font-medium',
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
        {slotAdjustedOf(day, slot) && <i className="absolute top-1 right-1 size-1.5 rounded-full bg-sky-500" />}
      </button>
    </td>
  )
}

/**
 * Bảng theo ngày: mỗi nhân sự hai dòng (Sáng, Chiều), thêm dòng Tối nếu có giờ ca tối; mỗi ngày hai cột (Vào, Ra).
 * Tổng công, đi muộn, thiếu chấm xem ở Chốt công tháng.
 */
export function AttendanceBoardTable({
  rows,
  days,
  month,
  calendar,
  today,
  eveningDepartments,
  onSelectDay,
  onSelectPerson,
}: {
  rows: BoardRow[]
  days: string[]
  /** Tháng đang xem "YYYY-MM": ngày ở tháng khác (Chủ nhật làm bù tính vào tháng này) ghi cả tháng. */
  month: string
  /** Lịch ngày nghỉ và Chủ nhật làm bù của tháng (máy chủ bản cũ không có: tô Chủ nhật). */
  calendar?: MonthScreenCalendar
  today: string
  /** Bộ phận có ca tối: nhân sự các bộ phận này luôn có dòng Tối. */
  eveningDepartments?: ReadonlySet<string>
  onSelectDay: (userId: string, date: string) => void
  onSelectPerson: (row: BoardRow) => void
}) {
  const indexed = useMemo(() => rows.map((row) => ({ row, byDate: dayIndex(row) })), [rows])
  const offDays = useMemo(() => new Set(days.filter((d) => isScreenDayOff(d, month, calendar))), [days, month, calendar])

  return (
    // Chỉ cuộn ngang; cuộn dọc đi theo trang để không có hai thanh cuộn.
    <div className="overflow-x-auto">
      <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th rowSpan={2} scope="col" className={cn(HEAD, PERSON_COL, LINE_BOTTOM, 'sticky left-0 z-2 border-r px-2.5')}>
              Nhân sự
            </th>
            <th rowSpan={2} scope="col" className={cn(HEAD, DEPARTMENT_COL, LINE_BOTTOM, 'hidden border-r md:table-cell')}>
              Bộ phận
            </th>
            <th rowSpan={2} scope="col" className={cn(HEAD, SHIFT_COL, LINE_BOTTOM, LINE_RIGHT, 'z-2 px-1')}>
              Buổi
            </th>
            {days.map((ymd) => {
              const tag = screenDayTag(ymd, calendar)
              return (
                <th
                  key={ymd}
                  colSpan={2}
                  scope="colgroup"
                  title={screenDayNote(ymd, month, calendar) ?? undefined}
                  className={cn(HEAD, LINE_RIGHT, offDays.has(ymd) && SUNDAY_HEAD, ymd === today && 'text-primary')}
                >
                  {screenDayLabel(ymd, month)}
                  <span className={cn('ml-1 text-[11px] font-normal text-muted-foreground', ymd === today && 'text-primary')}>
                    {weekdayShort(ymd)}
                  </span>
                  {tag && <span className="ml-1 text-[11px] font-medium text-primary">{tag}</span>}
                </th>
              )
            })}
          </tr>
          <tr>
            {days.flatMap((ymd) => {
              const sunday = offDays.has(ymd) && SUNDAY_HEAD
              return [
                <th key={`${ymd}-in`} scope="col" className={cn(SUB_HEAD, SLOT_COL, LINE_BOTTOM, SOFT_RIGHT, sunday)}>
                  Vào
                </th>,
                <th key={`${ymd}-out`} scope="col" className={cn(SUB_HEAD, SLOT_COL, LINE_BOTTOM, LINE_RIGHT, sunday)}>
                  Ra
                </th>,
              ]
            })}
          </tr>
        </thead>
        {indexed.map(({ row, byDate }) => {
          const name = displayName(row.user)
          return (
            <tbody key={row.user.id} className="group/row">
              {(hasEvening(row, eveningDepartments) ? SHIFTS : SHIFTS.slice(0, 2)).map((shift, s, list) => (
                <tr key={shift.label}>
                  {s === 0 && (
                    <>
                      <PersonCell person={row} rowSpan={list.length} className={LINE_BOTTOM} onClick={() => onSelectPerson(row)} />
                      <DepartmentCell person={row} rowSpan={list.length} className={LINE_BOTTOM} />
                    </>
                  )}
                  <th
                    scope="row"
                    className={cn(
                      SHIFT_COL,
                      LINE_RIGHT,
                      'z-1 bg-card px-1 text-center text-[11px] font-medium text-muted-foreground group-hover/row:bg-muted',
                      s === list.length - 1 ? LINE_BOTTOM : SOFT_BOTTOM,
                    )}
                  >
                    {shift.label}
                  </th>
                  {days.flatMap((ymd) =>
                    shift.slots.map((slot) => (
                      <SlotCell
                        key={`${ymd}-${slot}`}
                        name={name}
                        ymd={ymd}
                        slot={slot}
                        day={byDate.get(ymd)}
                        last={s === list.length - 1}
                        today={today}
                        off={offDays.has(ymd)}
                        onClick={() => onSelectDay(row.user.id, ymd)}
                      />
                    )),
                  )}
                </tr>
              ))}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}
