import { ArrowRight, ChevronRight, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { useState } from 'react'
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
import { SLOT_LABEL } from '@/features/attendance/attendance.types'
import { useAttendanceToday } from '@/features/attendance/use-attendance'
import type { User } from '@/features/auth/auth.types'
import { homePath } from '@/features/auth/use-auth'
import { useFeedbackCounts } from '@/features/feedbacks/use-feedbacks'
import { formatTime } from '@/lib/format'
import { SELF_SERVICE_ROLES, isManagerRole } from '@/lib/user-display'
import { cn } from '@/lib/utils'
import { NAV_GROUPS, type NavGroup } from './nav-items'
import { NavUser } from './nav-user'

export function AppSidebar({ user }: { user: User }) {
  const { pathname } = useLocation()
  const { isMobile, setOpenMobile, state } = useSidebar()
  // Điện thoại: chọn một mục thì đóng menu để thấy ngay trang vừa mở.
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false)
  }
  const isManagerOrAdmin = isManagerRole(user.role)
  const { data: feedbackCounts } = useFeedbackCounts(isManagerOrAdmin)
  const groups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) => {
      const roleOk = !item.roles || item.roles.includes(user.role)
      const emailOk = !item.emails || item.emails.includes(user.email)
      if (item.roles && item.emails) return roleOk || emailOk
      return roleOk && emailOk
    }),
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
          <NavSection
            key={group.label || group.items[0]?.url || 'top'}
            group={group}
            pathname={pathname}
            iconMode={!isMobile && state === 'collapsed'}
            feedbackOpen={feedbackCounts?.open}
            onNavigate={closeOnMobile}
          />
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

/** Nhóm từ 4 mục trở lên đóng mặc định. Bấm tiêu đề để mở hoặc đóng. Menu thu về biểu tượng thì vẫn hiện icon. */
function NavSection({
  group,
  pathname,
  iconMode,
  feedbackOpen,
  onNavigate,
}: {
  group: NavGroup
  pathname: string
  iconMode: boolean
  feedbackOpen: number | undefined
  onNavigate: () => void
}) {
  const collapsible = !!group.label && group.items.length >= 4
  const active = group.items.some((item) => item.url === pathname)
  const [open, setOpen] = useState(active)
  const showItems = !collapsible || iconMode || open

  return (
    <SidebarGroup>
      {group.label ? (
        collapsible ? (
          <SidebarGroupLabel
            asChild
            className={cn(
              'w-full cursor-pointer text-[11px] tracking-wider uppercase hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              active && 'text-sidebar-foreground',
            )}
          >
            <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
              <span className="flex-1 text-left">{group.label}</span>
              <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
            </button>
          </SidebarGroupLabel>
        ) : (
          <SidebarGroupLabel className="text-[11px] tracking-wider uppercase">{group.label}</SidebarGroupLabel>
        )
      ) : null}
      {showItems ? (
        <SidebarGroupContent>
          <SidebarMenu>
            {group.items.map((item) => {
              const showFeedbackBadge = item.badge === 'feedbackOpen' && typeof feedbackOpen === 'number' && feedbackOpen > 0
              return (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === item.url}
                    tooltip={item.title}
                    className="h-9 data-[active=true]:font-semibold data-[active=true]:shadow-sm data-[active=true]:ring-1 data-[active=true]:ring-border/60"
                  >
                    <NavLink to={item.url} onClick={onNavigate}>
                      <item.icon />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                  {showFeedbackBadge && <SidebarMenuBadge>{feedbackOpen}</SidebarMenuBadge>}
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroupContent>
      ) : null}
    </SidebarGroup>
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
