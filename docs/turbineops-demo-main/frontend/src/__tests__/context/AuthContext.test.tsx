import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { AuthProvider, useAuth } from '../../context/AuthContext'
import type { User } from '../../types'

const mockUser: User = {
  id: '123',
  name: 'Test User',
  email: 'test@example.com',
  role: 'ADMIN',
}

function TestComponent() {
  const { token, user, role, isAuthenticated, setAuth, logout } = useAuth()

  return (
    <div>
      <div data-testid="token">{token || 'no-token'}</div>
      <div data-testid="user">{user?.email || 'no-user'}</div>
      <div data-testid="role">{role || 'no-role'}</div>
      <div data-testid="is-authenticated">{isAuthenticated ? 'authenticated' : 'not-authenticated'}</div>
      <button onClick={() => setAuth('test-token', mockUser)}>Set Auth</button>
      <button onClick={() => logout()}>Logout</button>
    </div>
  )
}

describe('AuthContext', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('provides initial unauthenticated state', () => {
    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>,
    )

    expect(screen.getByTestId('token')).toHaveTextContent('no-token')
    expect(screen.getByTestId('user')).toHaveTextContent('no-user')
    expect(screen.getByTestId('role')).toHaveTextContent('no-role')
    expect(screen.getByTestId('is-authenticated')).toHaveTextContent('not-authenticated')
  })

  it('sets authentication state and persists to localStorage', () => {
    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>,
    )

    const setAuthButton = screen.getByRole('button', { name: 'Set Auth' })
    fireEvent.click(setAuthButton)

    expect(screen.getByTestId('token')).toHaveTextContent('test-token')
    expect(screen.getByTestId('user')).toHaveTextContent('test@example.com')
    expect(screen.getByTestId('role')).toHaveTextContent('ADMIN')
    expect(screen.getByTestId('is-authenticated')).toHaveTextContent('authenticated')

    expect(localStorage.getItem('token')).toBe('test-token')
    expect(localStorage.getItem('user')).toBe(JSON.stringify(mockUser))
  })

  it('loads authentication from localStorage on mount', () => {
    localStorage.setItem('token', 'persisted-token')
    localStorage.setItem('user', JSON.stringify(mockUser))

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>,
    )

    expect(screen.getByTestId('token')).toHaveTextContent('persisted-token')
    expect(screen.getByTestId('user')).toHaveTextContent('test@example.com')
    expect(screen.getByTestId('role')).toHaveTextContent('ADMIN')
    expect(screen.getByTestId('is-authenticated')).toHaveTextContent('authenticated')
  })

  it('clears authentication state on logout', () => {
    localStorage.setItem('token', 'test-token')
    localStorage.setItem('user', JSON.stringify(mockUser))

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>,
    )

    expect(screen.getByTestId('token')).toHaveTextContent('test-token')

    const logoutButton = screen.getByRole('button', { name: 'Logout' })
    fireEvent.click(logoutButton)

    expect(screen.getByTestId('token')).toHaveTextContent('no-token')
    expect(screen.getByTestId('user')).toHaveTextContent('no-user')
    expect(screen.getByTestId('role')).toHaveTextContent('no-role')
    expect(screen.getByTestId('is-authenticated')).toHaveTextContent('not-authenticated')

    expect(localStorage.getItem('token')).toBeNull()
    expect(localStorage.getItem('user')).toBeNull()
  })

  it('extracts role from user object', () => {
    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>,
    )

    const setAuthButton = screen.getByRole('button', { name: 'Set Auth' })
    fireEvent.click(setAuthButton)

    expect(screen.getByTestId('role')).toHaveTextContent('ADMIN')
  })
})
