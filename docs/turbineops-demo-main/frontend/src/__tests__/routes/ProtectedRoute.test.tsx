import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { ProtectedRoute } from '../../routes/ProtectedRoute'
import { AuthContext } from '../../context/AuthContext'
import { vi } from 'vitest'
import type { User } from '../../types'

function renderProtectedRoute(isAuthenticated: boolean) {
  const user: User | null = isAuthenticated
    ? { id: '1', name: 'Test', email: 'test@test.com', role: 'VIEWER' }
    : null

  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <AuthContext.Provider
        value={{
          token: isAuthenticated ? 'token' : null,
          user,
          role: user?.role ?? null,
          isAuthenticated,
          setAuth: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>Protected Content</div>} />
          </Route>
          <Route path="/login" element={<div>Login Page</div>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  it('renders protected content when authenticated', () => {
    renderProtectedRoute(true)
    expect(screen.getByText('Protected Content')).toBeInTheDocument()
  })

  it('redirects to /login when not authenticated', () => {
    renderProtectedRoute(false)
    expect(screen.getByText('Login Page')).toBeInTheDocument()
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument()
  })
})
