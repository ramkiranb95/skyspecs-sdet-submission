import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { AdminRoute } from '../../routes/AdminRoute'
import { AuthContext } from '../../context/AuthContext'
import { vi } from 'vitest'
import type { Role, User } from '../../types'

function renderAdminRoute(role: Role | null) {
  const user: User | null = role
    ? { id: '1', name: 'Test', email: 'test@test.com', role }
    : null

  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <AuthContext.Provider
        value={{
          token: role ? 'token' : null,
          user,
          role,
          isAuthenticated: !!role,
          setAuth: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <Routes>
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<div>Admin Content</div>} />
          </Route>
          <Route path="/turbines" element={<div>Turbines Page</div>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

describe('AdminRoute', () => {
  it('renders admin content for ADMIN role', () => {
    renderAdminRoute('ADMIN')
    expect(screen.getByText('Admin Content')).toBeInTheDocument()
  })

  it('redirects ENGINEER to /turbines', () => {
    renderAdminRoute('ENGINEER')
    expect(screen.getByText('Turbines Page')).toBeInTheDocument()
    expect(screen.queryByText('Admin Content')).not.toBeInTheDocument()
  })

  it('redirects VIEWER to /turbines', () => {
    renderAdminRoute('VIEWER')
    expect(screen.getByText('Turbines Page')).toBeInTheDocument()
    expect(screen.queryByText('Admin Content')).not.toBeInTheDocument()
  })

  it('redirects unauthenticated users to /turbines', () => {
    renderAdminRoute(null)
    expect(screen.getByText('Turbines Page')).toBeInTheDocument()
  })
})
