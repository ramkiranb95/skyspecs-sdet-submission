import { describe, it, expect, vi, beforeEach } from 'vitest'
import api from '../../api/client'
import { login, type LoginResponse } from '../../api/auth'

vi.mock('../../api/client')

describe('Auth API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('login', () => {
    it('posts credentials and returns login response', async () => {
      const mockResponse: LoginResponse = {
        access_token: 'jwt-token-abc',
        user: {
          id: 'user-1',
          name: 'Admin User',
          email: 'admin@example.com',
          role: 'ADMIN',
        },
      }
      ;(api.post as any).mockResolvedValue({ data: mockResponse })

      const result = await login('admin@example.com', 'secret')

      expect(api.post).toHaveBeenCalledWith('/auth/login', {
        email: 'admin@example.com',
        password: 'secret',
      })
      expect(result).toEqual(mockResponse)
    })

    it('returns access_token from response', async () => {
      const mockResponse: LoginResponse = {
        access_token: 'my-token',
        user: { id: 'u1', name: 'User', email: 'user@test.com', role: 'VIEWER' },
      }
      ;(api.post as any).mockResolvedValue({ data: mockResponse })

      const result = await login('user@test.com', 'pass')

      expect(result.access_token).toBe('my-token')
    })

    it('returns user data with role from response', async () => {
      const mockResponse: LoginResponse = {
        access_token: 'token',
        user: { id: 'eng-1', name: 'Engineer', email: 'eng@test.com', role: 'ENGINEER' },
      }
      ;(api.post as any).mockResolvedValue({ data: mockResponse })

      const result = await login('eng@test.com', 'pass')

      expect(result.user.role).toBe('ENGINEER')
      expect(result.user.email).toBe('eng@test.com')
    })

    it('propagates API errors', async () => {
      ;(api.post as any).mockRejectedValue(new Error('401 Unauthorized'))

      await expect(login('bad@test.com', 'wrong')).rejects.toThrow('401 Unauthorized')
    })
  })
})
