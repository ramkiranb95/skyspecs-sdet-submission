import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SeverityChip } from '../../components/SeverityChip'

describe('SeverityChip', () => {
  const severityColorMap = {
    1: { classes: ['bg-green-100', 'text-green-800'] },
    2: { classes: ['bg-lime-100', 'text-lime-800'] },
    3: { classes: ['bg-yellow-100', 'text-yellow-800'] },
    4: { classes: ['bg-orange-100', 'text-orange-800'] },
    5: { classes: ['bg-red-100', 'text-red-800'] },
  }

  it.each(Object.entries(severityColorMap))('renders severity %d with correct styling', (severity, { classes }) => {
    const level = parseInt(severity)
    render(<SeverityChip severity={level} />)
    const chip = screen.getByText(`${level}/5`)
    expect(chip).toBeInTheDocument()
    expect(chip).toHaveClass(...classes)
  })

  it('has proper chip styling classes', () => {
    render(<SeverityChip severity={3} />)
    const chip = screen.getByText('3/5')
    expect(chip).toHaveClass('inline-flex', 'items-center', 'rounded-full', 'px-2', 'py-0.5', 'text-xs', 'font-bold')
  })

  it('displays severity text in format "X/5"', () => {
    render(<SeverityChip severity={2} />)
    expect(screen.getByText('2/5')).toBeInTheDocument()
  })

  it('handles edge case severities with default styling', () => {
    render(<SeverityChip severity={10} />)
    const chip = screen.getByText('10/5')
    expect(chip).toBeInTheDocument()
    expect(chip).toHaveClass('bg-gray-100', 'text-gray-700')
  })
})
