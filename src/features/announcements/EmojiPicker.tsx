import { Search, Smile } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { normalizeSearch } from '@/lib/format'
import { cn } from '@/lib/utils'
import { EMOJI_GROUPS } from './emoji-data'

/** Icon hay dùng trong thông báo công ty, hiện đầu tiên khi mở bảng chọn: "icon|tên|từ khoá để tìm;từ khoá". */
const COMMON = `📢|Loa thông báo|quan trọng
📣|Loa cầm tay|thông báo
🔔|Chuông nhắc|thông báo
⚠️|Cảnh báo, lưu ý|quan trọng;chú ý
❗|Chấm than, quan trọng|chú ý;khẩn
‼️|Hai chấm than, khẩn|quan trọng;chú ý;gấp
🚨|Đèn báo khẩn, gấp|quan trọng
🔥|Lửa, nóng|gấp;hot
💡|Bóng đèn, mẹo
📌|Ghim|quan trọng;lưu ý
✅|Đã xong, đúng
❌|Không, sai
⛔|Cấm
🚫|Không được
🛑|Dừng lại
⭐|Ngôi sao|khen thưởng
✨|Lấp lánh, mới|chúc mừng
🆕|Mới
💯|100 điểm
🎯|Mục tiêu|KPI;chỉ tiêu
👉|Chỉ sang phải
👇|Chỉ xuống dưới
➡️|Mũi tên phải
▶️|Bắt đầu
🔹|Hình thoi xanh
🔸|Hình thoi cam
🔴|Chấm đỏ
🟠|Chấm cam
🟡|Chấm vàng
🟢|Chấm xanh lá
🔵|Chấm xanh dương
1️⃣|Số 1
2️⃣|Số 2
3️⃣|Số 3
4️⃣|Số 4
5️⃣|Số 5
6️⃣|Số 6
7️⃣|Số 7
8️⃣|Số 8
9️⃣|Số 9
🔟|Số 10
📅|Lịch làm việc|ngày;nghỉ
🗓️|Lịch tháng|ngày;nghỉ
⏰|Giờ, đồng hồ báo thức|giờ làm;nhắc;đi muộn
⏳|Hạn chót, còn thời gian|deadline
🕗|8 giờ
🕛|12 giờ
🕜|1 giờ 30
🕓|4 giờ
🕠|5 giờ 30
📍|Địa điểm
🏢|Văn phòng, công ty
🏬|Cửa hàng
🏠|Nhà, làm ở nhà|online
💼|Công việc
💻|Máy tính, online
📱|Điện thoại
📞|Gọi điện, liên hệ
📧|Email
🔗|Link
📎|Kẹp giấy, đính kèm
📝|Ghi chép, đơn từ|xin phép
📄|Tài liệu
📋|Danh sách, quy định|nội quy
📊|Báo cáo|KPI;doanh số
📈|Tăng trưởng, doanh số|KPI
💰|Tiền lương|thưởng;lương
💵|Tiền mặt|thưởng;lương
🧾|Hoá đơn
🔒|Khoá, bảo mật
🔑|Chìa khoá
🧹|Dọn vệ sinh
💎|Kim cương|trang sức
💍|Nhẫn|trang sức
👑|Vương miện|trang sức
🛍️|Mua sắm
📦|Hàng hoá, đơn hàng
🚚|Giao hàng
👥|Mọi người, nhân sự
🤝|Bắt tay, hợp tác|đối tác
🙏|Cảm ơn|trân trọng;xin lỗi
👏|Vỗ tay, khen thưởng|chúc mừng;hoan nghênh
💪|Cố lên
👍|Đồng ý
🙌|Hoan hô|chúc mừng
❤️|Trái tim|yêu thương;cảm ơn;trân trọng
😊|Vui vẻ
😍|Thích quá
🤗|Ôm, chào mừng|nhân viên mới
😢|Buồn, chia buồn
😷|Khẩu trang, ốm|nghỉ ốm
🎉|Chúc mừng|tiệc;năm mới
🎊|Pháo giấy|chúc mừng;tiệc;năm mới
🎁|Quà tặng|chúc mừng;thưởng
🏆|Cúp, thành tích|chúc mừng;khen thưởng;giải thưởng
🥇|Huy chương vàng, hạng nhất|chúc mừng;khen thưởng;giải thưởng
🎂|Sinh nhật|chúc mừng;tiệc
🥂|Nâng ly, liên hoan|chúc mừng;tiệc;tất niên
🍽️|Bữa ăn|ăn trưa;tiệc
☕|Cà phê
🧧|Lì xì, Tết|chúc mừng;năm mới;thưởng
🎆|Pháo hoa|Tết;chúc mừng;năm mới
🏮|Đèn lồng, Trung thu|Tết;năm mới
🎄|Giáng sinh
🌹|Hoa hồng|chúc mừng;8/3;20/10;phụ nữ
🌸|Hoa đào|Tết;chúc mừng;năm mới
🌼|Hoa mai|Tết;chúc mừng;năm mới
🍀|May mắn
✈️|Máy bay, công tác|du lịch
🏖️|Du lịch, nghỉ mát|nghỉ phép;nghỉ lễ
🚗|Ô tô, đi lại
🅿️|Chỗ để xe
☀️|Nắng, ca sáng
🌙|Trăng, ca tối|tăng ca
🌧️|Mưa
🌀|Bão
🎓|Đào tạo, tốt nghiệp
📚|Học tập
🎤|Micro, livestream
📷|Máy ảnh
🎬|Quay phim
🚀|Tên lửa, bứt phá|KPI
🇻🇳|Việt Nam|Quốc khánh;nghỉ lễ;30/4;2/9`

interface Emoji {
  icon: string
  name: string
  /** Chữ để tìm, đã bỏ dấu, có dấu cách đầu để so theo đầu từ. */
  nameKey: string
  tagsKey: string
}

const words = (text: string) => ` ${normalizeSearch(text).replace(/[,;:()]+/g, ' ')}`
const parse = (lines: string): Emoji[] =>
  lines.split('\n').map((line) => {
    const [icon, name, tags = ''] = line.split('|')
    return { icon, name, nameKey: words(name), tagsKey: words(tags) }
  })

let groups: { label: string; icon: string; items: Emoji[] }[] | undefined
/** Đọc bộ icon một lần, lúc mở bảng chọn lần đầu. */
const allGroups = () =>
  (groups ??= [{ label: 'Hay dùng', icon: '⭐', items: parse(COMMON) }, ...EMOJI_GROUPS.map((g) => ({ ...g, items: parse(g.items) }))])

/** Mọi từ gõ vào phải khớp đầu một từ trong tên hoặc từ khoá; khớp tên xếp trước. */
function searchEmoji(query: string): Emoji[] {
  const parts = normalizeSearch(query).split(/\s+/).filter(Boolean)
  const byName: Emoji[] = []
  const byTag: Emoji[] = []
  const seen = new Set<string>()
  for (const e of allGroups().flatMap((g) => g.items)) {
    if (seen.has(e.icon)) continue
    const inName = parts.every((p) => e.nameKey.includes(` ${p}`))
    if (!inName && !parts.every((p) => e.nameKey.includes(` ${p}`) || e.tagsKey.includes(` ${p}`))) continue
    seen.add(e.icon)
    ;(inName ? byName : byTag).push(e)
  }
  return [...byName, ...byTag]
}

/** Nút mở bảng chọn icon: có nhóm và ô tìm theo tên tiếng Việt (gõ không dấu cũng được). */
export function EmojiPicker({
  label,
  align = 'end',
  onPick,
  className,
}: {
  label: string
  align?: 'start' | 'end'
  onPick: (emoji: string) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    // modal: nằm trong hộp thoại, không có thì hộp thoại chặn mất thao tác lăn chuột trong bảng icon.
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} className={className}>
          <Smile />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        collisionPadding={8}
        aria-label="Chọn icon"
        className="flex max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-1rem))] flex-col"
        // Điện thoại: mở bảng không bật bàn phím ngay, che mất icon.
        onOpenAutoFocus={(e) => window.matchMedia('(pointer: coarse)').matches && e.preventDefault()}
        // Bấm icon xong con trỏ ở lại chỗ đang soạn (onPick tự focus), không quay về nút này.
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <EmojiPanel
          onPick={(icon) => {
            onPick(icon)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

function EmojiPanel({ onPick }: { onPick: (emoji: string) => void }) {
  const [group, setGroup] = useState(0)
  const [query, setQuery] = useState('')
  const searching = !!query.trim()
  const current = allGroups()[group]
  const items = searching ? searchEmoji(query) : current.items

  return (
    <>
      <div className="relative p-2 pb-1">
        <Search className="pointer-events-none absolute top-1/2 left-4.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Tìm icon"
          placeholder="Tìm icon: chúc mừng, lịch, quà…"
          className="h-9 pl-8 pointer-coarse:h-11"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !searching || !items.length) return
            e.preventDefault()
            onPick(items[0].icon)
          }}
        />
      </div>
      <div role="group" aria-label="Nhóm icon" className="flex border-b px-2">
        {allGroups().map((g, i) => {
          const active = !searching && i === group
          return (
            <button
              key={g.label}
              type="button"
              aria-label={g.label}
              title={g.label}
              aria-pressed={active}
              className={cn(
                '-mb-px flex h-9 min-w-0 flex-1 items-center justify-center rounded-t-md border-b-2 text-lg leading-none outline-none pointer-coarse:h-11',
                'hover:bg-accent focus-visible:bg-accent',
                active ? 'border-primary' : 'border-transparent opacity-70',
              )}
              onClick={() => {
                setQuery('')
                setGroup(i)
              }}
            >
              {g.icon}
            </button>
          )
        })}
      </div>
      {/* key: đổi nhóm hoặc tìm chữ khác thì bắt đầu lại từ đầu danh sách. */}
      <div key={searching ? query : current.label} className="h-72 min-h-0 overflow-y-auto overscroll-contain p-2 pt-1.5">
        <p className="px-1 pb-1 text-xs text-muted-foreground" aria-live="polite">
          {!searching ? current.label : items.length ? `${items.length.toLocaleString('vi-VN')} icon` : 'Không tìm thấy icon nào, thử từ khác'}
        </p>
        <div className="grid grid-cols-8 pointer-coarse:grid-cols-7">
          {items.map((e) => (
            <button
              key={e.icon}
              type="button"
              aria-label={e.name}
              title={e.name}
              className="flex h-10 items-center justify-center rounded-md text-[1.375rem] leading-none outline-none hover:bg-accent focus-visible:bg-accent pointer-coarse:h-11"
              onClick={() => onPick(e.icon)}
            >
              {e.icon}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
