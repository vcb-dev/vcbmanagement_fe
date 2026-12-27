import { Check, Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { getApiErrorMessage } from '@/lib/api-client'
import { eveningOrderValid, shiftOrderValid, type Department, type DepartmentInput, type ShiftTimes } from './departments.types'
import { useSaveDepartment } from './use-departments'

const EMPTY: DepartmentInput = {
  name: '',
  morningStart: '08:30',
  morningEnd: '11:45',
  afternoonStart: '13:20',
  afternoonEnd: '17:50',
  eveningStart: null,
  eveningEnd: null,
  saturdayEnd: null,
}

const TIME_FIELDS: { key: keyof ShiftTimes; label: string }[] = [
  { key: 'morningStart', label: 'Vào ca sáng' },
  { key: 'morningEnd', label: 'Ra ca sáng' },
  { key: 'afternoonStart', label: 'Vào ca chiều' },
  { key: 'afternoonEnd', label: 'Ra ca chiều' },
]

/** Bọc ở nơi dùng bằng `key` để form luôn bắt đầu từ dữ liệu của bộ phận đang mở. */
export function DepartmentFormDialog({ department, onClose }: { department: Department | null; onClose: () => void }) {
  const save = useSaveDepartment()
  const [form, setForm] = useState<DepartmentInput>(() =>
    department
      ? {
          name: department.name,
          morningStart: department.morningStart,
          morningEnd: department.morningEnd,
          afternoonStart: department.afternoonStart,
          afternoonEnd: department.afternoonEnd,
          eveningStart: department.eveningStart,
          eveningEnd: department.eveningEnd,
          saturdayEnd: department.saturdayEnd,
        }
      : EMPTY,
  )
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = form.name.trim().replace(/\s+/g, ' ')
    if (!name) return toast.error('Nhập tên bộ phận.')
    if (TIME_FIELDS.some(({ key }) => !form[key])) return toast.error('Nhập đủ 4 mốc giờ.')
    if (!shiftOrderValid(form)) return toast.error('Giờ phải theo thứ tự: vào sáng < ra sáng ≤ vào chiều < ra chiều.')
    const eveningErr = eveningOrderValid(form.afternoonEnd, form.eveningStart, form.eveningEnd)
    if (eveningErr) return toast.error(eveningErr)
    const eveningStart = form.eveningStart?.trim() || null
    const eveningEnd = form.eveningEnd?.trim() || null
    const saturdayEnd = form.saturdayEnd?.trim() || null
    save.mutate(
      { id: department?.id, input: { ...form, name, eveningStart, eveningEnd, saturdayEnd } },
      { onSuccess: onClose, onError: (err) => toast.error(getApiErrorMessage(err)) },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{department ? 'Sửa bộ phận' : 'Thêm bộ phận'}</DialogTitle>
          <DialogDescription>
            Giờ ca dùng để tính đi muộn, về sớm cho nhân sự thuộc bộ phận. Đổi giờ chỉ áp dụng từ lần chấm công sau, công đã
            chấm giữ nguyên.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate>
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="dept-name">Tên bộ phận</FieldLabel>
              <Input
                id="dept-name"
                value={form.name}
                maxLength={60}
                autoComplete="off"
                placeholder="Ví dụ: Kinh doanh Online"
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              {TIME_FIELDS.map(({ key }) => (
                <Field key={key}>
                  <FieldLabel htmlFor={`dept-${key}`}>{TIME_FIELDS.find((f) => f.key === key)?.label}</FieldLabel>
                  <Input
                    id={`dept-${key}`}
                    type="time"
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                </Field>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-4">
                <Field>
                  <FieldLabel htmlFor="dept-eveningStart">Vào ca tối</FieldLabel>
                  <Input
                    id="dept-eveningStart"
                    type="time"
                    value={form.eveningStart ?? ''}
                    onChange={(e) => setForm({ ...form, eveningStart: e.target.value || null })}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="dept-eveningEnd">Ra ca tối</FieldLabel>
                  <Input
                    id="dept-eveningEnd"
                    type="time"
                    value={form.eveningEnd ?? ''}
                    onChange={(e) => setForm({ ...form, eveningEnd: e.target.value || null })}
                  />
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">
                Để trống nếu bộ phận không có ca tối.
              </p>
            </div>
            <div className="space-y-1.5">
              <Field>
                <FieldLabel htmlFor="dept-saturdayEnd">Giờ về thứ 7</FieldLabel>
                <Input
                  id="dept-saturdayEnd"
                  type="time"
                  value={form.saturdayEnd ?? ''}
                  onChange={(e) => setForm({ ...form, saturdayEnd: e.target.value || null })}
                />
              </Field>
              <p className="text-xs text-muted-foreground">
                Chủ nhật làm bù cho thứ 7 cũng về theo giờ này. Để trống nếu thứ 7 làm giờ bình thường.
              </p>
            </div>
          </FieldGroup>
          <DialogFooter className="mt-6">
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
              Huỷ
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : <Check />}
              Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
