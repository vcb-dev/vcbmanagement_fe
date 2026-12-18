import { Check, Loader2, UserPlus } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { UserAvatar } from '@/components/layout/nav-user'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { EmploymentType, UserRole } from '@/features/auth/auth.types'
import { useMe } from '@/features/auth/use-auth'
import { shiftLabel, type Department } from '@/features/departments/departments.types'
import { useUpdateUserManager } from '@/features/user-managers/use-user-managers'
import { MANAGER_VIA_LABEL, type UserManagerInput, type UserManagerLink } from '@/features/user-managers/user-managers.types'
import { getApiErrorMessage } from '@/lib/api-client'
import { EMPLOYMENT_LABEL, ROLE_LABEL, ROLE_OPTIONS, displayName } from '@/lib/user-display'
import { useCreateUserProfile, useUpdateUserProfile } from './use-users'
import type { UserProfile } from './users.types'

/** Radix Select không nhận giá trị rỗng. */
const NONE = 'none'
/** Người quản lý lấy tự động theo HRM. */
const FROM_HRM = 'hrm'
/** Chỉ chặn lỗi gõ rõ ràng; backend kiểm tra kỹ hơn. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Mỗi vai trò được làm gì, hiện dưới ô chọn để admin chọn đúng. */
const ROLE_HINT: Record<UserRole, string> = {
  admin: 'Toàn quyền quản trị. Chấm công như mọi người.',
  manager: 'Vào các màn quản lý: chấm công, chốt công, tăng ca, duyệt đơn, feedback.',
  hr: 'Như quản trị viên. Chấm công như mọi người.',
  leader: 'Hiện dùng các màn của nhân viên: công, đơn và feedback của mình.',
  staff: 'Xem công, đơn và feedback của mình.',
}

/** Người quản lý hiện tại theo HRM, hiện dưới ô chọn khi để "Theo HRM". */
function hrmManagerHint(link: UserManagerLink | undefined): string {
  if (!link) return 'Chưa đọc từ HRM. Bấm "Lấy người quản lý từ HRM" ở trang Nhân sự (mỗi sáng 05:00 cũng tự đọc).'
  if (link.source === 'manual') return 'Lưu thì đọc ngay người quản lý từ HRM.'
  if (link.manager && link.via) return `${MANAGER_VIA_LABEL[link.via]} theo HRM: ${displayName(link.manager)}.`
  return `Theo HRM chưa tìm được (${link.note ?? 'không rõ lý do'}). Cảnh báo chưa chấm công gửi Quản trị viên / HR, đơn xin phép gửi chung Quản lý / HR.`
}

/**
 * Sửa hồ sơ nhân sự, hoặc thêm nhân sự khi không truyền `user`: cùng các ô, thêm ô email đăng nhập (tài khoản
 * không mật khẩu, đăng nhập bằng Google đúng email), bỏ ô trạng thái vì tài khoản mới luôn đang hoạt động.
 */
export function UserProfileDialog({
  user,
  departments,
  users,
  managerLink,
  onClose,
  onCreated,
}: {
  /** Không truyền = thêm nhân sự mới. */
  user?: UserProfile
  departments: Department[]
  /** Để chọn người quản lý. */
  users: UserProfile[]
  managerLink: UserManagerLink | undefined
  onClose: () => void
  /** Thêm xong, ngay trước khi đóng: để trang hiện người vừa thêm. */
  onCreated?: (user: UserProfile) => void
}) {
  const update = useUpdateUserProfile()
  const create = useCreateUserProfile()
  const updateManager = useUpdateUserManager()
  const { data: me } = useMe()
  // Backend cũng chặn: tự đổi vai trò có thể làm hệ thống không còn admin nào.
  const isSelf = !!user && me?.id === user.id
  const emailRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const [fullName, setFullName] = useState(user?.fullName ?? '')
  const [nameError, setNameError] = useState('')
  const [email, setEmail] = useState(user?.email ?? '')
  const [emailError, setEmailError] = useState('')
  const [role, setRole] = useState<UserRole>(user?.role ?? 'staff')
  const [departmentId, setDepartmentId] = useState(user?.department?.id ?? NONE)
  const [employmentType, setEmploymentType] = useState<EmploymentType>(user?.employmentType ?? 'full_time')
  const [officeFloor, setOfficeFloor] = useState(user?.officeFloor ? String(user.officeFloor) : NONE)
  const [contract, setContract] = useState(user?.contractStartDate ?? '')
  const [active, setActive] = useState(user?.isActive === false ? 'inactive' : 'active')
  const initialManager = managerLink?.source === 'manual' ? (managerLink.manager?.id ?? NONE) : FROM_HRM
  const [manager, setManager] = useState(initialManager)
  const selected = departments.find((d) => d.id === departmentId)
  const pending = update.isPending || create.isPending || updateManager.isPending
  // Người đang hoạt động (và người quản lý hiện tại dù đã ngừng, để ô chọn vẫn hiện đúng tên).
  const managerOptions = useMemo(
    () =>
      users
        .filter((u) => u.id !== user?.id && (u.isActive || u.id === initialManager))
        .sort((a, b) => displayName(a).localeCompare(displayName(b), 'vi')),
    [users, user?.id, initialManager],
  )

  const profileInput = () => ({
    role,
    departmentId: departmentId === NONE ? null : departmentId,
    employmentType,
    officeFloor: officeFloor === NONE ? null : (Number(officeFloor) as 4 | 5 | 6 | 7),
    contractStartDate: contract || null,
  })
  const managerInput = (): UserManagerInput =>
    manager === FROM_HRM ? { source: 'hrm' } : { source: 'manual', managerId: manager === NONE ? null : manager }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user) return addUser()
    const identity = checkIdentity()
    if (!identity) return
    try {
      await update.mutateAsync({
        id: user.id,
        input: {
          ...profileInput(),
          isActive: active === 'active',
          // Chỉ gửi khi đổi: hồ sơ cũ chưa có họ tên vẫn lưu được các ô khác.
          ...(identity.name && identity.name !== (user.fullName ?? '') ? { fullName: identity.name } : {}),
          ...(identity.email !== user.email ? { email: identity.email } : {}),
        },
      })
      if (manager !== initialManager) await updateManager.mutateAsync({ userId: user.id, input: managerInput() })
      onClose()
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    }
  }

  /**
   * Kiểm họ tên và email (thêm và sửa dùng chung); sai thì báo dưới ô và đưa con trỏ tới ô đầu tiên sai.
   * Họ tên bắt buộc, trừ khi sửa hồ sơ cũ vốn chưa có họ tên (để vẫn lưu được các ô khác).
   */
  const checkIdentity = (): { name: string; email: string } | null => {
    const name = fullName.trim().replace(/\s+/g, ' ')
    const value = email.trim().toLowerCase()
    const nameInvalid = name || (user && !user.fullName?.trim()) ? '' : 'Nhập họ tên'
    const invalid = !value ? 'Nhập email đăng nhập' : EMAIL_PATTERN.test(value) ? '' : 'Email không hợp lệ'
    setNameError(nameInvalid)
    setEmailError(invalid)
    if (nameInvalid || invalid) {
      ;(nameInvalid ? nameRef : emailRef).current?.focus()
      return null
    }
    return { name, email: value }
  }

  /** Tạo xong thì đóng ngay. Người quản lý lưu sau (đọc HRM mất vài giây), lỗi thì báo riêng vì tài khoản đã có. */
  const addUser = async () => {
    const identity = checkIdentity()
    if (!identity) return
    let created: UserProfile
    try {
      created = await create.mutateAsync({
        email: identity.email,
        fullName: identity.name,
        ...profileInput(),
      })
    } catch (err) {
      toast.error(getApiErrorMessage(err))
      return
    }
    onCreated?.(created)
    onClose()
    const fromHrm = manager === FROM_HRM
    updateManager.mutateAsync({ userId: created.id, input: managerInput() }).catch((err: unknown) => {
      const reason = getApiErrorMessage(err)
      toast.warning(
        fromHrm
          ? `Đã thêm ${created.email} nhưng chưa đọc được người quản lý từ HRM: ${reason}. Mỗi sáng 05:00 sẽ tự đọc lại.`
          : `Đã thêm ${created.email} nhưng chưa lưu được người quản lý: ${reason}. Bấm Sửa để đặt lại.`,
      )
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[min(92dvh,52rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="flex-row items-center gap-3 border-b px-5 py-4 pr-12 text-left sm:px-6">
          {user ? (
            <UserAvatar user={user} className="size-10 shrink-0 rounded-lg" />
          ) : (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <UserPlus className="size-5" />
            </span>
          )}
          <div className="min-w-0 space-y-0.5">
            <DialogTitle className="truncate text-base">{user ? displayName(user) : 'Thêm nhân sự'}</DialogTitle>
            <DialogDescription className={user ? 'truncate' : undefined}>
              {user ? user.email : 'Người này đăng nhập bằng tài khoản Google đúng email bên dưới.'}
            </DialogDescription>
          </div>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
            <Section title="Tài khoản">
              <Field data-invalid={!!nameError || undefined}>
                <FieldLabel htmlFor="user-name">Họ tên</FieldLabel>
                <Input
                  id="user-name"
                  ref={nameRef}
                  autoComplete="off"
                  autoCapitalize="words"
                  maxLength={100}
                  placeholder="Nguyễn Văn A"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value)
                    if (nameError) setNameError('')
                  }}
                  aria-invalid={!!nameError}
                />
                {nameError ? (
                  <FieldError>{nameError}</FieldError>
                ) : (
                  <FieldDescription>Tên hiện trên các màn chấm công, chốt công.</FieldDescription>
                )}
              </Field>
              <Field data-invalid={!!emailError || undefined}>
                <FieldLabel htmlFor="user-email">Email đăng nhập</FieldLabel>
                <Input
                  id="user-email"
                  ref={emailRef}
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  placeholder="ten@gmail.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (emailError) setEmailError('')
                  }}
                  aria-invalid={!!emailError}
                />
                {emailError ? (
                  <FieldError>{emailError}</FieldError>
                ) : (
                  <FieldDescription>
                    {user
                      ? 'Đổi email thì người này đăng nhập Google bằng email mới, email cũ không vào được nữa.'
                      : 'Email Google của nhân sự. Không cần mật khẩu.'}
                  </FieldDescription>
                )}
              </Field>
              {user && (
                <Field>
                  <FieldLabel htmlFor="user-active">Trạng thái</FieldLabel>
                  <Select value={active} onValueChange={setActive} disabled={isSelf}>
                    <SelectTrigger id="user-active" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Đang hoạt động</SelectItem>
                      <SelectItem value="inactive">Ngừng hoạt động</SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldDescription>
                    {isSelf
                      ? 'Không thể tự ngừng hoạt động tài khoản của chính mình.'
                      : active === 'active'
                        ? 'Đăng nhập, chấm công và nhận cảnh báo như bình thường.'
                        : 'Không đăng nhập được (đăng xuất khỏi mọi thiết bị), không bị nhắc chấm công. Dữ liệu cũ vẫn giữ.'}
                  </FieldDescription>
                </Field>
              )}
              <Field>
                <FieldLabel htmlFor="user-role">Vai trò</FieldLabel>
                <Select value={role} onValueChange={(v) => setRole(v as UserRole)} disabled={isSelf}>
                  <SelectTrigger id="user-role" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>{isSelf ? 'Không thể tự đổi vai trò của chính mình.' : ROLE_HINT[role]}</FieldDescription>
              </Field>
            </Section>

            <Section title="Công việc và chấm công">
              <Field>
                <FieldLabel htmlFor="user-department">Bộ phận</FieldLabel>
                <Select value={departmentId} onValueChange={setDepartmentId}>
                  <SelectTrigger id="user-department" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Chưa gán bộ phận</SelectItem>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription className="tabular-nums">
                  {selected ? `Ca ${shiftLabel(selected)}` : 'Chưa gán bộ phận thì dùng giờ làm mặc định của hệ thống.'}
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="user-floor">Tầng chấm công</FieldLabel>
                <Select value={officeFloor} onValueChange={setOfficeFloor}>
                  <SelectTrigger id="user-floor" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Chưa gán tầng</SelectItem>
                    <SelectItem value="4">Tầng 4</SelectItem>
                    <SelectItem value="5">Tầng 5</SelectItem>
                    <SelectItem value="6">Tầng 6</SelectItem>
                    <SelectItem value="7">Tầng 7</SelectItem>
                  </SelectContent>
                </Select>
                <FieldDescription>
                  Tầng 5 và 6 dùng chung nền văn phòng và Wi‑Fi. Tầng 4 và 7 chấm bằng đồng hồ tường, không kiểm tra Wi‑Fi.
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="user-type">Loại nhân sự</FieldLabel>
                <Select value={employmentType} onValueChange={(v) => setEmploymentType(v as EmploymentType)}>
                  <SelectTrigger id="user-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full_time">{EMPLOYMENT_LABEL.full_time}</SelectItem>
                    <SelectItem value="part_time">{EMPLOYMENT_LABEL.part_time}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="user-contract">Ngày đóng BHXH</FieldLabel>
                <Input
                  id="user-contract"
                  type="date"
                  min="2000-01-01"
                  max="2100-12-31"
                  value={contract}
                  onChange={(e) => setContract(e.target.value)}
                />
              </Field>
            </Section>

            <Section title="Duyệt đơn và nhận cảnh báo chấm công">
              <Field className="md:col-span-2">
                <FieldLabel htmlFor="user-manager">Người quản lý</FieldLabel>
                <Select value={manager} onValueChange={setManager}>
                  <SelectTrigger id="user-manager" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-80">
                    <SelectItem value={FROM_HRM}>Theo HRM (tự động)</SelectItem>
                    <SelectItem value={NONE}>Không có người quản lý</SelectItem>
                    {managerOptions.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {displayName(u)}
                        {!u.isActive && ' (ngừng hoạt động)'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>
                  {manager === FROM_HRM
                    ? user
                      ? hrmManagerHint(managerLink)
                      : 'Thêm xong đọc ngay người quản lý trên HRM theo email (mỗi sáng 05:00 cũng tự đọc lại).'
                    : manager === NONE
                      ? 'Cảnh báo chưa chấm công của người này gửi Quản trị viên / HR, đơn xin phép gửi chung Quản lý / HR. Đồng bộ HRM không ghi đè.'
                      : 'Đặt tay: người này duyệt đơn xin phép (cần vai trò Trưởng nhóm trở lên) và nhận cảnh báo khi nhân sự quá 10 phút chưa chấm công (tài khoản Quản lý không nhận cảnh báo). Đồng bộ HRM không ghi đè.'}
                </FieldDescription>
              </Field>
            </Section>
          </div>
          <DialogFooter className="m-0 gap-2 px-5 py-3 sm:items-center sm:px-6">
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Huỷ
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : user ? <Check /> : <UserPlus />}
              {user ? 'Lưu' : 'Thêm nhân sự'}
            </Button>
            {/* Đặt sau nút: điện thoại (cột đảo ngược) hiện trên nút, màn rộng đưa sang trái. */}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Một nhóm ô trong hộp thoại: tiêu đề nhỏ, các ô xếp 2 cột trên màn rộng. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 [&:not(:first-child)]:border-t [&:not(:first-child)]:pt-5">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">{children}</div>
    </section>
  )
}
