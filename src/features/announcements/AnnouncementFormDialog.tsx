import { Loader2, Save, Send } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { UserRole } from '@/features/auth/auth.types'
import { useMe } from '@/features/auth/use-auth'
import { ROLE_LABEL, ROLE_OPTIONS } from '@/lib/user-display'
import { cn } from '@/lib/utils'
import { MAX_CONTENT_LENGTH, MAX_TITLE_LENGTH, type SentAnnouncement } from './announcements.types'
import { useAnnouncementAudience, useCreateAnnouncement, useUpdateAnnouncement } from './use-announcements'

/**
 * Soạn thông báo mới, hoặc sửa thông báo đã gửi khi có `item` (bên gọi đặt `key` theo thông báo).
 * Soạn mới: mặc định chọn mọi vai trò (gửi tất cả nhân sự), gửi xong mới xoá nội dung đang soạn.
 */
export function AnnouncementFormDialog({
  item,
  open,
  onOpenChange,
}: {
  item?: SentAnnouncement
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data: me } = useMe()
  const { data: audience } = useAnnouncementAudience(open && !item)
  const create = useCreateAnnouncement()
  const update = useUpdateAnnouncement()
  const saving = create.isPending || update.isPending
  const [title, setTitle] = useState(item?.title ?? '')
  const [content, setContent] = useState(item?.content ?? '')
  const [roles, setRoles] = useState<UserRole[]>(item?.roles ?? ROLE_OPTIONS)
  const [requireAck, setRequireAck] = useState(false)

  const all = roles.length === ROLE_OPTIONS.length
  const toggle = (role: UserRole) =>
    setRoles((old) => ROLE_OPTIONS.filter((r) => (r === role ? !old.includes(r) : old.includes(r))))
  // Người soạn nằm trong nhóm nhận thì tự tính là đã nhận, không đếm vào số người phải nhận.
  const total = audience && !item ? roles.reduce((sum, r) => sum + audience[r], 0) - (me && roles.includes(me.role) ? 1 : 0) : null
  const changed =
    !item ||
    requireAck ||
    title.trim() !== item.title ||
    content.trim() !== item.content ||
    ROLE_OPTIONS.some((r) => roles.includes(r) !== item.roles.includes(r))
  const ready = changed && !!title.trim() && !!content.trim() && roles.length > 0 && total !== 0
  const removed = item ? ROLE_OPTIONS.filter((r) => item.roles.includes(r) && !roles.includes(r)) : []

  const submit = () => {
    if (!ready || saving) return
    const input = { title: title.trim(), content: content.trim(), roles }
    if (item) {
      update.mutate({ id: item.id, ...input, requireAck }, { onSuccess: () => onOpenChange(false) })
      return
    }
    create.mutate(
      input,
      {
        onSuccess: () => {
          setTitle('')
          setContent('')
          setRoles(ROLE_OPTIONS)
          onOpenChange(false)
        },
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="px-4 pt-4 pr-14 pb-3">
          <DialogTitle>{item ? 'Sửa thông báo' : 'Tạo thông báo'}</DialogTitle>
          <DialogDescription>
            {item ? 'Người nhận thấy nội dung mới ở chuông thông báo.' : 'Người nhận phải xem và bấm Đã nhận thì mới chấm công được.'}
          </DialogDescription>
        </DialogHeader>
        <form
          id="announcement-form"
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pt-1 pb-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <Field>
            <FieldLabel htmlFor="announcement-title">Tiêu đề</FieldLabel>
            <Input
              id="announcement-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="Lịch nghỉ Tết Dương lịch"
              className="pointer-coarse:h-11"
              autoComplete="off"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="announcement-content">Nội dung</FieldLabel>
            <Textarea
              id="announcement-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={MAX_CONTENT_LENGTH}
              className="max-h-72 min-h-32"
            />
          </Field>
          <FieldSet className="gap-2">
            <FieldLegend variant="label" className="mb-0">
              Người nhận
            </FieldLegend>
            <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
              <RoleCheck className="sm:col-span-2" label="Tất cả nhân sự" checked={all} onChange={() => setRoles(all ? [] : ROLE_OPTIONS)} />
              {ROLE_OPTIONS.map((role) => (
                <RoleCheck
                  key={role}
                  label={ROLE_LABEL[role]}
                  count={item ? undefined : audience?.[role]}
                  checked={roles.includes(role)}
                  onChange={() => toggle(role)}
                />
              ))}
            </div>
            {removed.length > 0 && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Thông báo sẽ bị gỡ khỏi chuông của {removed.map((r) => ROLE_LABEL[r]).join(', ')}.
              </p>
            )}
          </FieldSet>
          {item && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm">
              <input
                type="checkbox"
                checked={requireAck}
                onChange={(e) => setRequireAck(e.target.checked)}
                className="mt-0.5 size-5 shrink-0 accent-primary md:size-4"
              />
              <span>
                <span className="font-medium">Yêu cầu mọi người nhận lại</span>
                <span className="block text-xs text-muted-foreground">
                  Người đã nhận phải xem và bấm Đã nhận lại mới chấm công được. Bỏ trống nếu chỉ sửa lỗi chính tả.
                </span>
              </span>
            </label>
          )}
        </form>
        <DialogFooter className="mx-0 mb-0 items-center sm:justify-between">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {roles.length === 0
              ? 'Chọn ít nhất một vai trò nhận'
              : item
                ? requireAck
                  ? 'Mọi người sẽ được báo lại'
                  : 'Người đã nhận không phải nhận lại'
                : total === null
                  ? ' '
                  : total === 0
                    ? 'Chưa có ai khác thuộc vai trò đã chọn'
                    : `Gửi tới ${total.toLocaleString('vi-VN')} người`}
          </p>
          <Button type="submit" form="announcement-form" className="w-full pointer-coarse:h-11 sm:w-auto" disabled={!ready || saving}>
            {saving ? <Loader2 className="animate-spin" /> : item ? <Save /> : <Send />}
            {item ? 'Lưu thay đổi' : 'Gửi thông báo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RoleCheck({
  label,
  count,
  checked,
  onChange,
  className,
}: {
  label: string
  count?: number
  checked: boolean
  onChange: () => void
  className?: string
}) {
  return (
    <label className={cn('flex min-h-9 cursor-pointer items-center gap-2.5 text-sm pointer-coarse:min-h-11', className)}>
      <input type="checkbox" checked={checked} onChange={onChange} className="size-5 shrink-0 accent-primary md:size-4" />
      <span>{label}</span>
      {count !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{count.toLocaleString('vi-VN')}</span>}
    </label>
  )
}
