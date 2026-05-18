import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Navbar } from '../../components/Navbar'
import { AuthContext } from '../../context/AuthContext'
import type { User } from '../../types'

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => mockNavigate }
})

function renderNavbar(user: User | null, logout = vi.fn()) {
  const token = user ? 'test-token' : null
  return render(
    <MemoryRouter>
      <AuthContext.Provider
        value={{
          token,
          user,
          role: user?.role ?? null,
          isAuthenticated: !!token,
          setAuth: vi.fn(),
          logout,
        }}
      >
        <Navbar />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const adminUser: User = { id: '1', name: 'Alice', email: 'alice@test.com', role: 'ADMIN' }
const engineerUser: User = { id: '2', name: 'Bob', email: 'bob@test.com', role: 'ENGINEER' }

describe('Navbar', () => {
  it('renders the brand name', () => {
    renderNavbar(engineerUser)
    expect(screen.getByText('TurbineOps')).toBeInTheDocument()
  })

  it('renders main navigation links', () => {
    renderNavbar(engineerUser)
    expect(screen.getByRole('link', { name: 'Turbines' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inspections' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Repair Plans' })).toBeInTheDocument()
  })

  it('shows Admin link for ADMIN role', () => {
    renderNavbar(adminUser)
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument()
  })

  it('hides Admin link for non-ADMIN role', () => {
    renderNavbar(engineerUser)
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('displays the logged-in user name', () => {
    renderNavbar(adminUser)
    expect(screen.getByText('Alice')).toBeInTheDocument()
  })

  it('calls logout and navigates to /login on Logout click', () => {
    const logout = vi.fn()
    renderNavbar(adminUser, logout)

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))

    expect(logout).toHaveBeenCalled()
    expect(mockNavigate).toHaveBeenCalledWith('/login')
  })

  it('shows Logout button', () => {
    renderNavbar(engineerUser)
    expect(screen.getByRole('button', { name: 'Logout' })).toBeInTheDocument()
  })
})
