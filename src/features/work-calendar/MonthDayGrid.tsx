import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { keepKeyboardClosedOnTouch } from '@/lib/touch'
import { cn } from '@/lib/utils'
import { DayEditor } from './DayEditor'
import {
  OFF_HATCH,
  WEEKDAY_NAME,
  editOf,
  isChanged,
  isDefaultDayOff,
  isHoliday,
  type CalendarDay,
  type Draft,
  type DraftDay,
} from './work-calendar.types'

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

/** Cùng kiểu ô với lịch tháng ở Công của tôi: viền rõ, nền thẻ; ngày nghỉ nền xám có gạch chéo. */
const CELL =
  'relative flex min-h-14 flex-col items-start rounded-lg border p-1 text-left transition-colors outline-none sm:min-h-24 sm:p-2 focus-visible:ring-2 focus-visible:ring-ring/50'

/**
 * Lưới lịch tháng (Thứ Hai → Chủ nhật), hai trạng thái: Đi làm (nền thẻ) và Nghỉ (nền xám gạch chéo, có lý do nếu ghi).
 * Chủ nhật đi làm có nhãn xanh. Bấm một ngày mở khung sửa ngay cạnh ô; ngày đã đổi mà chưa lưu có chấm xanh ở góc.
 */
export function MonthDayGrid({
  days,
  draft,
  today,
  openDate,
  onOpenDate,
  onChange,
}: {
  days: CalendarDay[]
  draft: Draft
  today: string
  /** Ngày đang mở khung sửa. */
  openDate: string | null
  onOpenDate: (date: string | null) => void
  onChange: (date: string, patch: Partial<DraftDay>) => void
}) {
  const lead = days.length ? (days[0].weekday + 6) % 7 : 0

  return (
    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
      {WEEKDAYS.map((w) => (
        <div
          key={w}
          aria-hidden
          className={cn('pb-1 text-center text-[11px] font-semibold text-muted-foreground', w === 'CN' && 'text-foreground/70')}
        >
          {w}
        </div>
      ))}
      {Array.from({ length: lead }).map((_, i) => (
        <div key={`lead-${i}`} aria-hidden />
      ))}
      {days.map((day) => {
        const edit = editOf(day, draft)
        const changed = isChanged(day, draft)
        const note = edit.dayOff ? edit.note.trim() : ''
        const holiday = isHoliday(edit)
        /** Chủ nhật đi làm: điều đáng chú ý nên có nhãn riêng. Ngày thường đi làm không cần chữ. */
        const workingSunday = !edit.dayOff && isDefaultDayOff(day)
        const open = openDate === day.date
        const isToday = day.date === today
        return (
          <Popover key={day.date} open={open} onOpenChange={(next) => onOpenDate(next ? day.date : null)}>
            <PopoverTrigger asChild>
              <button
                type="button"
                data-day={day.date}
                aria-label={`${WEEKDAY_NAME[day.weekday]} ${Number(day.date.slice(8))}: ${holiday ? 'nghỉ lễ chính' : edit.dayOff ? 'nghỉ' : 'đi làm'}${note ? `, ${note}` : ''}${changed ? ', chưa lưu' : ''}`}
                style={edit.dayOff ? OFF_HATCH : undefined}
                className={cn(
                  CELL,
                  edit.dayOff
                    ? 'border-foreground/10 bg-muted/70 hover:border-foreground/30'
                    : workingSunday
                      ? 'border-primary/40 bg-primary/[0.04] hover:border-primary/70'
                      : 'border-foreground/20 bg-card hover:border-primary/50 hover:bg-primary/[0.03]',
                  open && 'border-primary ring-2 ring-primary/25',
                )}
              >
                <span
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums',
                    edit.dayOff && 'text-muted-foreground',
                    isToday && 'bg-primary text-primary-foreground',
                  )}
                >
                  {Number(day.date.slice(8))}
                </span>

                {(edit.dayOff || workingSunday) && (
                  <span className="mt-auto flex w-full min-w-0 flex-col items-start gap-1">
                    {/* Điện thoại: chữ trơn cho vừa ô 40px; màn rộng: nhãn có nền. */}
                    <span
                      className={cn(
                        'max-w-full truncate text-[10px] leading-tight font-medium tracking-tight',
                        'sm:rounded sm:px-1.5 sm:py-0.5 sm:text-[11px] sm:tracking-normal',
                        edit.dayOff
                          ? 'text-muted-foreground sm:bg-card sm:ring-1 sm:ring-foreground/10'
                          : 'text-primary sm:bg-primary/10',
                      )}
                    >
                      {holiday ? 'Nghỉ lễ' : edit.dayOff ? 'Nghỉ' : 'Đi làm'}
                    </span>
                    {note && (
                      <span className="hidden w-full truncate text-[11px] leading-tight font-medium text-foreground/75 sm:block" title={note}>
                        {note}
                      </span>
                    )}
                  </span>
                )}

                {changed && (
                  <span
                    className="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-card sm:top-2 sm:right-2"
                    aria-hidden
                  />
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              collisionPadding={12}
              className="w-80 overflow-hidden p-0"
              onOpenAutoFocus={keepKeyboardClosedOnTouch}
            >
              <DayEditor day={day} edit={edit} onChange={(patch) => onChange(day.date, patch)} onDone={() => onOpenDate(null)} />
            </PopoverContent>
          </Popover>
        )
      })}
    </div>
  )
}
