import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest'
import axios from 'axios'

vi.mock('axios')

describe('API Client', () => {
  let interceptorFn: (config: any) => any

  const mockInterceptors = {
    request: { use: vi.fn() },
    response: { use: vi.fn() },
  }
  const mockAxiosInstance = { interceptors: mockInterceptors }

  beforeAll(async () => {
    ;(axios.create as ReturnType<typeof vi.fn>).mockReturnValue(mockAxiosInstance)
    await import('../../api/client')
    interceptorFn = mockInterceptors.request.use.mock.calls[0][0]
  })

  beforeEach(() => {
    localStorage.clear()
  })

  it('creates axios instance with baseURL', () => {
    expect(axios.create).toHaveBeenCalledWith({ baseURL: '/api' })
  })

  it('adds Authorization header when token exists in localStorage', () => {
    localStorage.setItem('token', 'test-jwt-token')
    const config = { headers: {} }
    const result = interceptorFn(config)
    expect(result.headers.Authorization).toBe('Bearer test-jwt-token')
  })

  it('does not add Authorization header when token is absent', () => {
    const config = { headers: {} }
    const result = interceptorFn(config)
    expect(result.headers.Authorization).toBeUndefined()
  })

  it('returns the config object from interceptor', () => {
    const config = { headers: {}, method: 'get' }
    const result = interceptorFn(config)
    expect(result).toBe(config)
  })

  it('preserves existing headers when adding Authorization', () => {
    localStorage.setItem('token', 'test-token')
    const config = { headers: { 'Content-Type': 'application/json' } }
    const result = interceptorFn(config)
    expect(result.headers['Content-Type']).toBe('application/json')
    expect(result.headers.Authorization).toBe('Bearer test-token')
  })
})
