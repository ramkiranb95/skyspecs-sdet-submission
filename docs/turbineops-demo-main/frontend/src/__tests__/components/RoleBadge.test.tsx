import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RoleBadge } from '../../components/RoleBadge'

describe('RoleBadge', () => {
  it('renders ADMIN role with correct styling', () => {
    render(<RoleBadge role="ADMIN" />)
    const badge = screen.getByText('ADMIN')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveClass('bg-purple-100', 'text-purple-800')
  })

  it('renders ENGINEER role with correct styling', () => {
    render(<RoleBadge role="ENGINEER" />)
    const badge = screen.getByText('ENGINEER')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveClass('bg-blue-100', 'text-blue-800')
  })

  it('renders VIEWER role with correct styling', () => {
    render(<RoleBadge role="VIEWER" />)
    const badge = screen.getByText('VIEWER')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveClass('bg-gray-100', 'text-gray-700')
  })

  it('has proper badge styling classes', () => {
    render(<RoleBadge role="ADMIN" />)
    const badge = screen.getByText('ADMIN')
    expect(badge).toHaveClass('inline-flex', 'items-center', 'rounded-full', 'px-2', 'py-0.5', 'text-xs', 'font-semibold')
  })
})
