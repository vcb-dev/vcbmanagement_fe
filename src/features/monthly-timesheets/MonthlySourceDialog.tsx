import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PERFECT_ATTENDANCE_RULE } from '@/features/perfect-attendance/perfect-attendance.types'

const SOURCES = [
  ['Công máy, thiếu in/out, đi muộn', 'Tự động từ chấm công, tính lại mỗi lần tải trang'],
  ['Đi muộn', 'Tổng số phút muộn trong tháng. Ca có đơn xin đi muộn được duyệt được trừ vào 60 phút đi muộn có phép của tháng, hết thì tính như thường'],
  ['Làm online 80% lương', 'Tự cộng ca làm online 80% lương theo đơn đã duyệt; quản lý sửa được trên bảng hoặc trong chi tiết từng người'],
  ['Ngày lễ', 'Tự cộng 1 công mỗi ngày lễ chính đánh dấu ở màn Ngày nghỉ & công chuẩn; quản lý sửa được trên bảng hoặc trong chi tiết từng người (vd người vào làm sau ngày lễ)'],
  ['Phép', 'Quản lý nhập, ghi thẳng vào phép tháng của phép năm nên số phép còn lại tự trừ'],
  ['Tăng ca', 'Quản lý nhập theo từng ngày trong chi tiết từng người'],
  ['Tăng ca Chủ nhật', 'Chỉ Kinh doanh, tự tính: 0,25 công mỗi ca làm vào Chủ nhật. Chưa đủ công chuẩn thì bù vào tổng công trước, phần dư hiện ở cột Tăng ca CN'],
  ['Tổng công', 'Công máy + làm online 80% lương + ngày lễ + phép, do hệ thống tự tính; Kinh doanh chưa đủ công chuẩn thì cộng thêm tăng ca Chủ nhật'],
  ['Đạt chuyên cần', `${PERFECT_ATTENDANCE_RULE}. Xét khi tháng đã kết thúc; admin, quản lý không xét`],
  ['Bộ phận', 'Theo hồ sơ nhân sự hiện tại'],
] as const

export function MonthlySourceDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dữ liệu chốt công tháng</DialogTitle>
          <DialogDescription>Mỗi dòng là bản chốt công của một nhân sự full-time trong tháng.</DialogDescription>
        </DialogHeader>
        <dl className="divide-y rounded-lg border text-sm">
          {SOURCES.map(([label, value]) => (
            <div key={label} className="grid gap-1 px-3 py-2 sm:grid-cols-[11rem_1fr] sm:gap-3">
              <dt className="font-medium">{label}</dt>
              <dd className="text-muted-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
          <li>Không có bước chốt riêng: bảng luôn theo chấm công mới nhất và tự tải lại mỗi 30 giây.</li>
          <li>
            Ca nào có chấm công (giờ vào hoặc giờ ra) được 0,5 công. Ca chỉ có một mốc vẫn được tính công nhưng ghi là một lần
            thiếu in/out. Hôm nay chỉ tính ca không chấm bù được nữa (vd đã vào ca chiều mà chưa ra ca sáng).
          </li>
          <li>Xin phép và tăng ca (giờ) ghi riêng, không cộng vào tổng công.</li>
        </ul>
      </DialogContent>
    </Dialog>
  )
}
