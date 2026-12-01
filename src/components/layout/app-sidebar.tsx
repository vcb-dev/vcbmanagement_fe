import { ArrowRight, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { BrandMark } from '@/components/brand-logo'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { canSeeAbsenceAlerts, useAbsenceAlertSummary } from '@/features/absence-alerts/use-absence-alerts'
import { SLOT_LABEL } from '@/features/attendance/attendance.types'
import { useAttendanceToday } from '@/features/attendance/use-attendance'
import type { User } from '@/features/auth/auth.types'
import { homePath } from '@/features/auth/use-auth'
import { useFeedbackCounts } from '@/features/feedbacks/use-feedbacks'
import { useLeavePendingCount } from '@/features/leave-requests/use-leave-requests'
import { formatTime } from '@/lib/format'
import { SELF_SERVICE_ROLES, isLeaveReviewer, isManagerRole } from '@/lib/user-display'
import { cn } from '@/lib/utils'
import { NAV_GROUPS } from './nav-items'
import { NavUser } from './nav-user'

export function AppSidebar({ user }: { user: User }) {
  const { pathname } = useLocation()
  const { isMobile, setOpenMobile } = useSidebar()
  // Điện thoại: chọn một mục thì đóng menu để thấy ngay trang vừa mở.
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false)
  }
  const isManagerOrAdmin = isManagerRole(user.role)
  const { data: feedbackCounts } = useFeedbackCounts(isManagerOrAdmin)
  const { data: leavePending } = useLeavePendingCount(isLeaveReviewer(user.role))
  const { data: alertSummary } = useAbsenceAlertSummary()
  const groups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter(
      (item) =>
        (!item.roles || item.roles.includes(user.role)) &&
        (item.when !== 'absenceAlerts' || canSeeAbsenceAlerts(alertSummary)),
    ),
  })).filter((g) => g.items.length > 0)

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        {/* Thu về dạng biểu tượng thì nút mở rộng xuống dưới logo. */}
        <SidebarMenu className="flex-row items-center gap-1 group-data-[collapsible=icon]:flex-col">
          <SidebarMenuItem className="min-w-0 flex-1">
            <SidebarMenuButton size="lg" asChild className="hover:bg-transparent">
              <NavLink to={homePath(user.role)} onClick={closeOnMobile}>
                <BrandMark className="h-8 w-auto max-w-[7.5rem] group-data-[collapsible=icon]:size-8" />
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-semibold">VCB Management</span>
                  <span className="truncate text-xs text-muted-foreground">Viên Chi Bảo</span>
                </div>
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          {isMobile ? (
            <Button variant="ghost" size="icon" className="size-11 shrink-0" onClick={() => setOpenMobile(false)} aria-label="Đóng menu">
              <X className="size-5" />
            </Button>
          ) : (
            <CollapseButton />
          )}
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label || 'top'}>
            {group.label ? (
              <SidebarGroupLabel className="text-[11px] tracking-wider uppercase">{group.label}</SidebarGroupLabel>
            ) : null}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const showFeedbackBadge =
                    item.badge === 'feedbackOpen' &&
                    typeof feedbackCounts?.open === 'number' &&
                    feedbackCounts.open > 0

                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname === item.url}
                        tooltip={item.title}
                        className="h-9 data-[active=true]:font-semibold data-[active=true]:shadow-sm data-[active=true]:ring-1 data-[active=true]:ring-border/60"
                      >
                        <NavLink to={item.url} onClick={closeOnMobile}>
                          <item.icon />
                          <span>{item.title}</span>
                        </NavLink>
                      </SidebarMenuButton>
                      {showFeedbackBadge && (
                        <SidebarMenuBadge>{feedbackCounts.open}</SidebarMenuBadge>
                      )}
                      {/* Chỉ đếm đơn gửi đích danh mình: trưởng nhóm là đơn của nhóm, quản lý / HR là đơn gửi Quản lý / HR. */}
                      {item.badge === 'leavePending' && (leavePending?.pendingForMe ?? 0) > 0 && (
                        <SidebarMenuBadge>{leavePending!.pendingForMe}</SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        {SELF_SERVICE_ROLES.includes(user.role) && <TodayWidget onNavigate={closeOnMobile} />}
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

/** Màn rộng: thu menu về dạng biểu tượng hoặc mở rộng lại. */
function CollapseButton() {
  const { open, toggleSidebar } = useSidebar()
  const label = open ? 'Thu gọn menu' : 'Mở rộng menu'
  const Icon = open ? PanelLeftClose : PanelLeftOpen
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
      onClick={toggleSidebar}
      aria-label={label}
      title={label}
      aria-expanded={open}
    >
      <Icon className="size-4" />
    </Button>
  )
}

function TodayWidget({ onNavigate }: { onNavigate: () => void }) {
  const { data, isPending } = useAttendanceToday()
  if (isPending || !data) {
    return (
      <div className="mx-0.5 mb-1 min-h-[5.75rem] rounded-xl border bg-card p-3 group-data-[collapsible=icon]:hidden" />
    )
  }
  const { record, nextSlot } = data
  const last = record?.punches.at(-1)
  const working = !!last?.slot.endsWith('_in')
  const label = !record
    ? 'Bạn chưa chấm công hôm nay'
    : last
      ? `${SLOT_LABEL[last.slot]} lúc ${formatTime(last.at)}`
      : 'Đã chấm công'

  return (
    <Link
      to="/attendance"
      onClick={onNavigate}
      className="group/today mx-0.5 mb-1 block rounded-xl border bg-card p-3 shadow-xs transition-shadow hover:shadow-md group-data-[collapsible=icon]:hidden"
    >
      <div className="flex items-center gap-2">
        <span className="relative flex size-2">
          {!record && <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-75" />}
          <span
            className={cn(
              'relative inline-flex size-2 rounded-full',
              !record ? 'bg-amber-500' : working ? 'bg-emerald-500' : 'bg-muted-foreground',
            )}
          />
        </span>
        <span className="text-xs font-medium">Chấm công hôm nay</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 flex items-center gap-1 text-xs font-medium text-primary">
        {nextSlot ? `Chấm công ${SLOT_LABEL[nextSlot].toLowerCase()}` : 'Xem chi tiết'}
        <ArrowRight className="size-3 transition-transform group-hover/today:translate-x-0.5" />
      </p>
    </Link>
  )
}
