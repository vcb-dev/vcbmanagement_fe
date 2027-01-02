import {
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  CalendarOff,
  CalendarRange,
  ChartPie,
  ClipboardCheck,
  ClockCheck,
  ClockPlus,
  FileCheck,
  FileClock,
  Megaphone,
  MessageSquare,
  Radio,
  ScanFace,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import type { UserRole } from '@/features/auth/auth.types'
import { ADMIN_ROLES, LEAVE_REVIEWER_ROLES, MANAGER_ROLES, SELF_SERVICE_ROLES, STAFF_ROLES } from '@/lib/user-display'

export interface NavItem {
  title: string
  url: string
  icon: LucideIcon
  description?: string
  roles?: UserRole[]
  emails?: string[]
  /** Đơn chờ duyệt không còn huy hiệu ở menu: đã chuyển vào chuông thông báo. */
  badge?: 'feedbackOpen'
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: '',
    items: [
      { title: 'Chấm công', url: '/attendance', icon: CalendarClock, description: 'Vào ca, ra ca & bảng công', roles: SELF_SERVICE_ROLES },
      { title: 'Đăng ký khuôn mặt', url: '/face', icon: ScanFace, description: 'Đăng ký khuôn mặt của bạn', roles: SELF_SERVICE_ROLES },
    ],
  },
  {
    label: '',
    items: [
      {
        title: 'Chấm công của nhân sự',
        url: '/team-board',
        icon: UsersRound,
        description: 'Xem giờ vào, giờ ra từng ngày của nhân sự bạn quản lý',
        roles: ['leader'],
      },
    ],
  },
  {
    label: 'Tổng quan',
    items: [
      {
        title: 'Tổng quan',
        url: '/overview',
        icon: ChartPie,
        description: 'Đi làm, không đi làm, đi muộn, đơn xin đi muộn / về sớm theo ngày và theo tháng',
        roles: MANAGER_ROLES,
      },
      {
        title: 'Công của tôi',
        url: '/my-timesheet',
        icon: CalendarDays,
        description: 'Lịch chấm công và công tháng của bạn',
        // Admin và quản lý chỉ dùng các màn quản lý.
        roles: STAFF_ROLES,
      },
      {
        title: 'Feedback của tôi',
        url: '/my-feedbacks',
        icon: MessageSquare,
        description: 'Trao đổi với quản lý về công các tháng của bạn',
        roles: STAFF_ROLES,
      },
      {
        title: 'Đơn xin phép',
        url: '/my-leave-requests',
        icon: FileClock,
        description: 'Xin nghỉ phép, đi muộn, về sớm, làm việc ngoài văn phòng',
        roles: STAFF_ROLES,
      },
    ],
  },
  {
    label: 'Chấm công',
    items: [
      {
        title: 'Bảng chấm công',
        url: '/attendance-board',
        icon: CalendarRange,
        description: 'Giờ vào, giờ ra từng ngày của mọi nhân sự, bổ sung giờ cho ngày đã qua',
        roles: MANAGER_ROLES,
      },
      {
        title: 'Chốt công tháng',
        url: '/monthly-timesheets',
        icon: CalendarCheck,
        description: 'Công tháng của nhân sự full-time, tự cập nhật theo chấm công',
        roles: MANAGER_ROLES,
      },
      {
        title: 'Tăng ca',
        url: '/overtime',
        icon: ClockPlus,
        description: 'Tăng ca theo ngày của nhân sự full-time',
        roles: MANAGER_ROLES,
      },
      {
        title: 'Đi muộn',
        url: '/late',
        icon: TriangleAlert,
        description: 'Đi muộn theo ngày và theo mốc của nhân sự',
        roles: MANAGER_ROLES,
      },
      {
        title: 'Công part-time',
        url: '/part-time-timesheets',
        icon: ClipboardCheck,
        description: 'Công tháng của nhân sự part-time, tự cập nhật theo chấm công',
        roles: MANAGER_ROLES,
      },
    ],
  },
  {
    label: 'Duyệt',
    items: [
      {
        title: 'Theo dõi Livestream',
        url: '/live-monitor',
        icon: Radio,
        description: 'Theo dõi chấm công nhân sự Livestream, xác nhận hoặc huỷ công',
        roles: MANAGER_ROLES,
        emails: ['tff1310@gmail.com'],
      },
      {
        title: 'Duyệt đăng ký khuôn mặt',
        url: '/face/review',
        icon: ShieldCheck,
        description: 'Duyệt khi nhân viên xin đăng ký khuôn mặt lần nữa',
        roles: ADMIN_ROLES,
      },
      {
        title: 'Duyệt đơn xin phép',
        url: '/leave-requests',
        icon: FileCheck,
        description: 'Duyệt đơn nghỉ phép, đi muộn, về sớm, làm việc ngoài văn phòng',
        roles: LEAVE_REVIEWER_ROLES,
      },
      {
        title: 'Duyệt tăng ca',
        url: '/overtime-approvals',
        icon: ClockCheck,
        description: 'Duyệt ảnh check-in / check-out tăng ca, chỉ tính tăng ca khi được duyệt',
        roles: LEAVE_REVIEWER_ROLES,
      },
    ],
  },
  {
    label: 'Cài đặt',
    items: [
      {
        title: 'Phép năm',
        url: '/annual-leaves',
        icon: CalendarHeart,
        description: 'Phép năm và ngày nghỉ các tháng của nhân sự full-time',
        roles: MANAGER_ROLES,
      },
      {
        title: 'Ngày nghỉ & công chuẩn',
        url: '/work-calendar',
        icon: CalendarOff,
        description: 'Ngày nghỉ từng tháng (kể cả Chủ nhật nghỉ / đi làm) và công chuẩn',
        roles: MANAGER_ROLES,
      },
      {
        title: 'Bộ phận & giờ làm',
        url: '/departments',
        icon: Building2,
        description: 'Giờ ca của bộ phận và mốc đi muộn',
        roles: MANAGER_ROLES,
      },
      {
        title: 'Danh sách nhân sự',
        url: '/users',
        icon: Users,
        description: 'Bộ phận, loại nhân sự và ngày đóng BHXH',
        roles: MANAGER_ROLES,
      },
    ],
  },
  {
    label: 'Tiện ích',
    items: [
      {
        title: 'Feedback',
        url: '/feedbacks',
        icon: MessageSquare,
        description: 'Trao đổi về bản chốt công các tháng',
        roles: MANAGER_ROLES,
        badge: 'feedbackOpen',
      },
      {
        title: 'Thông báo nhân sự',
        url: '/announcements',
        icon: Megaphone,
        description: 'Gửi thông báo quan trọng, nhân sự phải bấm Đã nhận mới chấm công được',
        // Chỉ admin, không gồm HR (khớp @Roles('admin') ở BE).
        roles: ['admin'],
      },
      { title: 'Trợ lý AI', url: '/assistant', icon: Sparkles, description: 'Hỏi đáp với AI nội bộ' },
    ],
  },
]
