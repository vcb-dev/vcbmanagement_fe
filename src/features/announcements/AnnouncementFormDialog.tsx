import { Loader2, Save, Send } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { UserRole } from '@/features/auth/auth.types'
import { useMe } from '@/features/auth/use-auth'
import { ROLE_LABEL, ROLE_OPTIONS } from '@/lib/user-display'
import { cn } from '@/lib/utils'
import { fromEditorDoc, replaceMediaKeys, toEditorDoc } from './announcement-format'
import { AnnouncementEditor, type EditorHandle } from './AnnouncementEditor'
import { isBadLink, toLinks, type LinkRow } from './attachments'
import { AttachmentsField } from './AttachmentsField'
import { MAX_CONTENT_LENGTH, MAX_TITLE_LENGTH, type SentAnnouncement } from './announcements.types'
import { EmojiPicker } from './EmojiPicker'
import { useAttachmentUploads } from './use-attachment-uploads'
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
  // Nội dung cũ đọc qua trình soạn rồi mới so, để chỉ mở ra xem thì không bị tính là đã sửa.
  const [original] = useState(() => fromEditorDoc(toEditorDoc(item?.content ?? '')))
  const [content, setContent] = useState(original)
  const [roles, setRoles] = useState<UserRole[]>(item?.roles ?? ROLE_OPTIONS)
  const [requireAck, setRequireAck] = useState(false)
  const uploads = useAttachmentUploads(item?.attachments, content)
  const editorRef = useRef<EditorHandle>(null)
  const [originalLinks] = useState<LinkRow[]>(() =>
    (item?.attachments ?? [])
      .filter((a) => a.kind === 'link')
      .map((a, key) => ({ key, url: a.url ?? '', name: a.name === a.url ? '' : a.name })),
  )
  const [links, setLinks] = useState(originalLinks)
  const [originalFiles] = useState(uploads.keys.join())
  const titleRef = useRef<HTMLInputElement>(null)

  const all = roles.length === ROLE_OPTIONS.length
  const toggle = (role: UserRole) =>
    setRoles((old) => ROLE_OPTIONS.filter((r) => (r === role ? !old.includes(r) : old.includes(r))))
  // Người soạn nằm trong nhóm nhận thì tự tính là đã nhận, không đếm vào số người phải nhận.
  const total = audience && !item ? roles.reduce((sum, r) => sum + audience[r], 0) - (me && roles.includes(me.role) ? 1 : 0) : null
  const changed =
    !item ||
    requireAck ||
    title.trim() !== item.title ||
    content !== original ||
    uploads.keys.join() !== originalFiles ||
    JSON.stringify(toLinks(links)) !== JSON.stringify(toLinks(originalLinks)) ||
    ROLE_OPTIONS.some((r) => roles.includes(r) !== item.roles.includes(r))
  const tooLong = content.length > MAX_CONTENT_LENGTH
  const badLink = links.some(isBadLink)
  const attachmentsReady = !uploads.uploading && !uploads.failed && !badLink
  const ready = changed && !!title.trim() && !!content && !tooLong && roles.length > 0 && total !== 0 && attachmentsReady
  const removed = item ? ROLE_OPTIONS.filter((r) => item.roles.includes(r) && !roles.includes(r)) : []

  /** Câu ở chân form: việc còn thiếu trước khi gửi, hoặc thông báo sẽ tới ai. */
  const status = () => {
    if (uploads.uploading) return 'Đang tải file lên, tải xong mới gửi được'
    if (uploads.failed) return 'Có file tải lỗi, hãy tải lại hoặc bỏ ra'
    if (badLink) return 'Có link đính kèm chưa đúng'
    if (roles.length === 0) return 'Chọn ít nhất một vai trò nhận'
    if (item) return requireAck ? 'Mọi người sẽ được báo lại' : 'Người đã nhận không phải nhận lại'
    if (total === null) return ' '
    return total === 0 ? 'Chưa có ai khác thuộc vai trò đã chọn' : `Gửi tới ${total.toLocaleString('vi-VN')} người`
  }

  const addTitleEmoji = (emoji: string) => {
    const el = titleRef.current
    const start = el?.selectionStart ?? title.length
    const next = title.slice(0, start) + emoji + title.slice(el?.selectionEnd ?? start)
    if (next.length > MAX_TITLE_LENGTH) return
    setTitle(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + emoji.length, start + emoji.length)
    })
  }

  const submit = () => {
    if (!ready || saving) return
    const input = {
      title: title.trim(),
      content: item && content === original ? item.content : replaceMediaKeys(content, uploads.idOf),
      roles,
      attachmentIds: uploads.ids,
      links: toLinks(links),
    }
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
          uploads.clear()
          setLinks([])
          onOpenChange(false)
        },
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="flex max-h-[min(92dvh,54rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(60rem,calc(100%-2rem))]">
        <DialogHeader className="px-4 pt-4 pr-14 pb-3 md:px-6 md:pt-5">
          <DialogTitle>{item ? 'Sửa thông báo' : 'Tạo thông báo'}</DialogTitle>
          <DialogDescription>
            {item ? 'Người nhận thấy nội dung mới ở chuông thông báo.' : 'Người nhận phải đọc hết và bấm Đã nhận thì mới chấm công được.'}
          </DialogDescription>
        </DialogHeader>
        <form
          id="announcement-form"
          className="grid min-h-0 flex-1 content-start gap-x-6 gap-y-5 overflow-y-auto overscroll-contain px-4 pt-1 pb-4 md:grid-cols-[minmax(0,1fr)_16rem] md:px-6 md:pb-6"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <div className="min-w-0 space-y-4">
            <Field>
              <FieldLabel htmlFor="announcement-title">Tiêu đề</FieldLabel>
              <div className="relative">
                <Input
                  ref={titleRef}
                  id="announcement-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={MAX_TITLE_LENGTH}
                  placeholder="Lịch nghỉ Tết Dương lịch"
                  className="h-10 pr-12 pointer-coarse:h-11"
                  autoComplete="off"
                />
                <EmojiPicker
                  label="Chèn icon vào tiêu đề"
                  className="absolute top-1/2 right-1 size-8 -translate-y-1/2 pointer-coarse:right-0 pointer-coarse:size-11"
                  onPick={addTitleEmoji}
                />
              </div>
            </Field>
            <Field>
              <FieldLabel id="announcement-content-label" onClick={() => document.getElementById('announcement-content')?.focus()}>
                Nội dung
              </FieldLabel>
              <AnnouncementEditor
                ref={editorRef}
                id="announcement-content"
                labelledBy="announcement-content-label"
                value={content}
                onChange={setContent}
                announcementId={item?.id}
                uploads={uploads}
              />
              {content.length > MAX_CONTENT_LENGTH * 0.9 && (
                <p className={cn('text-xs tabular-nums', tooLong ? 'text-destructive' : 'text-muted-foreground')} aria-live="polite">
                  {content.length.toLocaleString('vi-VN')}/{MAX_CONTENT_LENGTH.toLocaleString('vi-VN')} ký tự
                  {tooLong && ', hãy rút gọn nội dung'}
                </p>
              )}
            </Field>
            <AttachmentsField announcementId={item?.id} uploads={uploads} editorRef={editorRef} links={links} onLinksChange={setLinks} />
          </div>
          <div className="space-y-4 md:border-l md:pl-6">
            <FieldSet className="gap-2">
              <FieldLegend variant="label" className="mb-0">
                Người nhận
              </FieldLegend>
              <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2 md:grid-cols-1">
                <RoleCheck className="sm:col-span-2 md:col-span-1" label="Tất cả nhân sự" checked={all} onChange={() => setRoles(all ? [] : ROLE_OPTIONS)} />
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
                    Người đã nhận phải đọc hết và bấm Đã nhận lại mới chấm công được. Bỏ trống nếu chỉ sửa lỗi chính tả.
                  </span>
                </span>
              </label>
            )}
          </div>
        </form>
        <DialogFooter className="mx-0 mb-0 items-center sm:justify-between md:px-6">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {status()}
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
