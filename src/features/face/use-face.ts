import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { apiClient, getApiErrorMessage } from '@/lib/api-client'
import type { FaceAdminRow, FaceMe, FaceProfileStatus, FaceReenrollAdminRow, FaceReenrollStatus, LivenessStep, ScanKind } from './face.types'

export interface ScanStartResult {
  sessionId: string
  kind: ScanKind
  steps: LivenessStep[]
  stepIndex: number
  hint: string
}

export interface ScanFrameResult {
  done: boolean
  kind: ScanKind
  sessionId?: string
  stepIndex: number
  steps: LivenessStep[]
  hint: string
  poseOk?: boolean
  streak?: number
  /** Số giây còn lại trước khi chụp ảnh nhìn thẳng. */
  holdSeconds?: number | null
  saving?: boolean
  /** Đăng ký lại: đã chụp đủ 3 góc, cần nhập lý do trước khi gửi HR. */
  needsReason?: boolean
  livenessExpiresAt?: string
  me?: FaceMe
}

const KEY = ['face'] as const

async function get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const res = await apiClient.get<{ data: T }>(url, { params })
  return res.data.data
}

export function useFaceMe() {
  return useQuery({
    queryKey: [...KEY, 'me'],
    queryFn: () => get<FaceMe>('/face/me'),
  })
}

export function useStartScan() {
  return useMutation({
    mutationFn: async (kind: ScanKind) => {
      const res = await apiClient.post<{ data: ScanStartResult }>('/face/scan/start', { kind })
      return res.data.data
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
}

export function useScanFrame() {
  return useMutation({
    mutationFn: async ({ sessionId, frame }: { sessionId: string; frame: Blob }) => {
      const form = new FormData()
      form.append('sessionId', sessionId)
      form.append('frame', frame, 'frame.jpg')
      const res = await apiClient.post<{ data: ScanFrameResult }>('/face/scan/frame', form)
      return res.data.data
    },
  })
}

export function useScanStatus() {
  return useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await apiClient.get<{ data: ScanFrameResult }>(`/face/scan/${sessionId}`)
      return res.data.data
    },
  })
}

export function useFaceAdmin(status?: FaceProfileStatus) {
  return useQuery({
    queryKey: [...KEY, 'admin', status ?? 'all'],
    queryFn: () => get<FaceAdminRow[]>('/face/admin', status ? { status } : undefined),
    staleTime: 15_000,
    retry: 1,
    placeholderData: (prev) => prev,
  })
}

export function useRequestFaceReenroll() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { sessionId: string; reason: string }) => apiClient.post('/face/reenroll', body),
    onSuccess: () => {
      toast.success('Đã gửi yêu cầu. Chờ HR duyệt rồi mới đăng ký lại')
      void queryClient.invalidateQueries({ queryKey: KEY })
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
}

export function useFaceReenrollAdmin(status?: FaceReenrollStatus) {
  return useQuery({
    queryKey: [...KEY, 'reenroll', status ?? 'all'],
    queryFn: () => get<FaceReenrollAdminRow[]>('/face/admin/reenroll', status ? { status } : undefined),
    staleTime: 15_000,
    retry: 1,
    placeholderData: (prev) => prev,
  })
}

export function useReviewFaceReenroll() {
  const queryClient = useQueryClient()
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: KEY })
  const approve = useMutation({
    mutationFn: (id: string) => apiClient.post(`/face/admin/reenroll/${id}/approve`),
    onSuccess: () => {
      toast.success('Đã duyệt. Nhân viên có thể mở camera để đăng ký lại')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      apiClient.post(`/face/admin/reenroll/${id}/reject`, { reason }),
    onSuccess: () => {
      toast.success('Đã từ chối đăng ký lại')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
  return { approve, reject }
}

export function useReviewFace() {
  const queryClient = useQueryClient()
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: KEY })
    void queryClient.invalidateQueries({ queryKey: ['attendance', 'today'] })
  }
  const approve = useMutation({
    mutationFn: (userId: string) => apiClient.post(`/face/admin/${userId}/approve`),
    onSuccess: () => {
      toast.success('Đã duyệt khuôn mặt')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
  const reject = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason?: string }) =>
      apiClient.post(`/face/admin/${userId}/reject`, { reason }),
    onSuccess: () => {
      toast.success('Đã từ chối đăng ký')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
  const remove = useMutation({
    mutationFn: (userId: string) => apiClient.delete(`/face/admin/${userId}`),
    onSuccess: () => {
      toast.success('Đã xoá đăng ký khuôn mặt')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })
  return { approve, reject, remove }
}
