import { ArrowRightLeft, Check, CircleCheck, RotateCcw } from 'lucide-react'
import { DateInput } from '@/components/date-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDate, formatDayMonth, formatMonth, weekdayShort } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  OFF_HATCH,
  WEEKDAY_NAME,
  isDefaultDayOff,
  isHoliday,
  makeupOf,
  type CalendarDay,
  type DraftDay,
} from './work-calendar.types'

/** Ngày ở tháng khác thì ghi cả năm, để rõ là tháng nào. */
const dateIn = (ymd: string, month: string) => (ymd.startsWith(month) ? formatDayMonth(ymd) : formatDate(ymd))

/**
 * Sửa một ngày trong khung mở ra cạnh ô lịch: chọn Đi làm / Nghỉ (hai ô chọn có hình ô lịch thu nhỏ, giống trên lịch),
 * đánh dấu ngày lễ chính (Kinh doanh cũng nghỉ), ghi lý do nghỉ, hoặc về mặc định. Mọi thay đổi vào bản nháp; chỉ lưu khi
 * bấm Lưu lịch ở thanh dưới cùng.
 * Chủ nhật đi làm là làm bù: chọn ngày nghỉ được bù bằng ô chọn ngày (tháng bất kỳ). Ngày đang được một Chủ nhật
 * làm bù (`makeupBy`) là ngày nghỉ bù: không đổi đi làm / nghỉ ở đây mà ở Chủ nhật đó.
 * Khung chia ba phần đầu / thân / chân như các khung khác của màn; `PopoverContent` để `p-0`.
 */
export function DayEditor({
  day,
  month,
  edit,
  makeupBy,
  makeupError,
  onChange,
  onDone,
}: {
  day: CalendarDay
  /** Tháng đang sửa "YYYY-MM". */
  month: string
  edit: DraftDay
  /** Chủ nhật làm bù cho ngày này (theo bản nháp, hoặc Chủ nhật tháng khác đã lưu); null khi không phải ngày nghỉ bù. */
  makeupBy: string | null
  /** Chủ nhật: lý do không chọn được ngày được bù đang chọn (Chủ nhật, ngày lễ, đã có Chủ nhật khác bù), null khi được. */
  makeupError: string | null
  onChange: (patch: Partial<DraftDay>) => void
  onDone: () => void
}) {
  const fallbackOff = isDefaultDayOff(day)
  const custom = edit.dayOff !== fallbackOff || isHoliday(edit) || edit.note.trim() !== ''
  const noteId = `day-note-${day.date}`
  const makeupId = `day-makeup-${day.date}`
  const holiday = isHoliday(edit)
  const sunday = day.weekday === 0
  const target = makeupOf(day, edit)
  /** Ngày đang nghỉ trên lịch: nghỉ theo trạng thái riêng hoặc là ngày nghỉ bù. */
  const off = edit.dayOff || !!makeupBy
  const options = [
    { dayOff: false, label: 'Đi làm', hint: sunday ? 'Làm bù cho ngày nghỉ khác' : 'Có trong công chuẩn' },
    { dayOff: true, label: 'Nghỉ', hint: 'Ngoài công chuẩn' },
  ] as const

  return (
    <div>
      <div className="border-b border-b-foreground/10 px-4 pt-3.5 pb-3">
        <p className="text-[15px] leading-5 font-semibold">
          {WEEKDAY_NAME[day.weekday]}, {formatDayMonth(day.date)}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {makeupBy ? (
            'Ngày nghỉ bù'
          ) : (
            <>
              Mặc định {fallbackOff ? 'nghỉ' : 'đi làm'}
              {edit.dayOff !== fallbackOff && <span className="font-medium text-primary"> · đã đổi</span>}
            </>
          )}
        </p>
      </div>

      <div className="space-y-3 px-4 py-3.5">
        {makeupBy ? (
          // Ngày được bù luôn nghỉ: đổi ở ngày Chủ nhật làm bù (có thể ở lịch tháng khác).
          <div className="flex items-start gap-2.5 rounded-lg border border-foreground/15 bg-muted/40 px-3 py-2.5" style={OFF_HATCH}>
            <ArrowRightLeft aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <p className="min-w-0 text-[13px] leading-5">
              <b className="font-semibold">Nghỉ bù</b>: Chủ nhật {dateIn(makeupBy, month)} đi làm bù cho ngày này.{' '}
              <span className="text-muted-foreground">
                {makeupBy.startsWith(month)
                  ? 'Muốn đổi thì sửa ở ngày Chủ nhật đó.'
                  : `Muốn đổi thì sửa ở lịch ${formatMonth(makeupBy.slice(0, 7)).toLowerCase()}.`}
              </span>
            </p>
          </div>
        ) : (
          <div role="radiogroup" aria-label={`Ngày ${formatDayMonth(day.date)}`} className="grid grid-cols-2 gap-2">
            {options.map((o) => {
              const active = edit.dayOff === o.dayOff
              return (
                <button
                  key={o.label}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChange(o.dayOff ? { dayOff: true } : { dayOff: false, holiday: false })}
                  className={cn(
                    'relative flex min-w-0 flex-col items-start gap-2 rounded-lg border p-2.5 text-left transition-colors outline-none',
                    'focus-visible:ring-2 focus-visible:ring-ring/50',
                    active
                      ? 'border-primary bg-primary/[0.04] ring-1 ring-primary'
                      : 'border-foreground/15 hover:border-foreground/35 hover:bg-muted/40',
                  )}
                >
                  {/* Ô lịch thu nhỏ: đúng kiểu ô của ngày đó trên lịch khi chọn. */}
                  <span
                    aria-hidden
                    style={o.dayOff ? OFF_HATCH : undefined}
                    className={cn(
                      'h-6 w-8 rounded-[5px] border',
                      o.dayOff ? 'border-foreground/15 bg-muted/70' : 'border-foreground/25 bg-card',
                    )}
                  />
                  <span className="min-w-0">
                    <span className={cn('block text-sm leading-5 font-semibold', !active && 'text-foreground/80')}>{o.label}</span>
                    <span className="block text-[11px] leading-4 text-muted-foreground">{o.hint}</span>
                  </span>
                  {active && <CircleCheck aria-hidden className="absolute top-2 right-2 size-4 text-primary" />}
                </button>
              )
            })}
          </div>
        )}

        {sunday && !edit.dayOff && (
          <div className="space-y-1.5">
            <p className="text-xs leading-none font-medium">Làm bù cho ngày</p>
            <DateInput
              aria-label={`Ngày được Chủ nhật ${formatDayMonth(day.date)} làm bù`}
              value={edit.makeupFor}
              onChange={(v) => onChange({ makeupFor: v })}
              className={cn(
                'flex w-full pointer-coarse:h-10',
                (!target || makeupError) && 'border-amber-500/70 dark:border-amber-400/60',
              )}
            />
            <p
              id={makeupId}
              className={cn(
                'text-[11px] leading-4',
                target && !makeupError ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400',
              )}
            >
              {makeupError
                ? `${weekdayShort(target)} ${formatDate(target)}: ${makeupError}.`
                : !target
                  ? 'Chủ nhật đi làm là làm bù: chọn ngày được nghỉ bù (tháng nào cũng được).'
                  : target.startsWith(month)
                    ? `${weekdayShort(target)} ${formatDayMonth(target)} thành ngày nghỉ bù. Công chuẩn tháng này giữ nguyên.`
                    : `${weekdayShort(target)} ${formatDate(target)} thành ngày nghỉ bù. Công Chủ nhật này tính vào ${formatMonth(target.slice(0, 7)).toLowerCase()}, không tính vào tháng này.`}
            </p>
          </div>
        )}

        {edit.dayOff && !makeupBy && (
          <button
            type="button"
            role="checkbox"
            aria-checked={holiday}
            onClick={() => onChange({ holiday: !holiday })}
            className={cn(
              'flex w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors outline-none',
              'focus-visible:ring-2 focus-visible:ring-ring/50',
              holiday ? 'border-primary bg-primary/[0.04]' : 'border-foreground/15 hover:border-foreground/35 hover:bg-muted/40',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[4px] border',
                holiday ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/30 bg-card',
              )}
            >
              {holiday && <Check className="size-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0">
              <span className="block text-sm leading-5 font-medium">Ngày lễ chính</span>
              <span className="block text-[11px] leading-4 text-muted-foreground">
                Mọi nhân sự full-time được 1 công lễ ở Chốt công tháng. Kinh doanh cũng nghỉ, trừ khỏi công chuẩn Kinh
                doanh. Ngày nghỉ bù quanh ngày lễ thì không chọn.
              </span>
            </span>
          </button>
        )}

        {off && (
          <div className="space-y-1.5">
            <Label htmlFor={noteId} className="text-xs font-medium">
              Lý do nghỉ <span className="font-normal text-muted-foreground">· không bắt buộc</span>
            </Label>
            <Input
              id={noteId}
              value={edit.note}
              maxLength={120}
              placeholder={makeupBy ? 'vd: Nghỉ bù Tết Dương lịch' : sunday ? 'vd: Nghỉ cuối tuần' : 'vd: Nghỉ lễ Quốc khánh'}
              onChange={(e) => onChange({ note: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && onDone()}
            />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-t-foreground/10 bg-muted/30 px-3 py-2.5">
        {custom ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground pointer-coarse:h-10"
            onClick={() => onChange({ dayOff: fallbackOff, holiday: false, note: '', makeupFor: '' })}
          >
            <RotateCcw />
            Về mặc định
          </Button>
        ) : (
          <span />
        )}
        <Button type="button" size="sm" className="min-w-16 pointer-coarse:h-10" onClick={onDone}>
          Xong
        </Button>
      </div>
    </div>
  )
}
