import { apiClient, clearCsrfMemory } from '@/lib/api-client'
import type { ApiResponse, LoginPayload, User } from './auth.types'

export const authApi = {
  googleLoginUrl(handoff?: string) {
    const base = `${apiClient.defaults.baseURL}/auth/google`
    return handoff ? `${base}?handoff=${handoff}` : base
  },

  async googleHandoff(handoff: string): Promise<User | null> {
    const res = await apiClient.post<ApiResponse<{ status: 'pending' | 'done'; user?: User }>>('/auth/google/handoff', {
      handoff,
    })
    return res.data.data.status === 'done' ? (res.data.data.user ?? null) : null
  },

  async providers(): Promise<{ google: boolean; password?: boolean }> {
    const res = await apiClient.get<ApiResponse<{ google: boolean; password?: boolean }>>('/auth/providers')
    return res.data.data
  },

  async me(): Promise<User> {
    const res = await apiClient.get<ApiResponse<User>>('/auth/me')
    return res.data.data
  },

  async login(payload: LoginPayload): Promise<User> {
    const res = await apiClient.post<ApiResponse<{ user: User }>>('/auth/login', payload)
    return res.data.data.user
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout')
    } finally {
      clearCsrfMemory()
    }
  },
}
