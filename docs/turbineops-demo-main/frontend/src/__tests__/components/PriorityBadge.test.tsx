import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PriorityBadge } from '../../components/PriorityBadge'

describe('PriorityBadge', () => {
  it('renders HIGH priority with correct styling', () => {
    render(<PriorityBadge priority="HIGH" />)
    const badge = screen.getByText('HIGH')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveClass('bg-red-100', 'text-red-800')
  })

  it('renders MEDIUM priority with correct styling', () => {
    render(<PriorityBadge priority="MEDIUM" />)
    const badge = screen.getByText('MEDIUM')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveClass('bg-yellow-100', 'text-yellow-800')
  })

  it('renders LOW priority with correct styling', () => {
    render(<PriorityBadge priority="LOW" />)
    const badge = screen.getByText('LOW')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveClass('bg-green-100', 'text-green-800')
  })

  it('has proper badge styling classes', () => {
    render(<PriorityBadge priority="HIGH" />)
    const badge = screen.getByText('HIGH')
    expect(badge).toHaveClass('inline-flex', 'items-center', 'rounded-full', 'px-2.5', 'py-0.5', 'text-xs', 'font-semibold')
  })
})
