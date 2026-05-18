import React from 'react'

const colors: Record<number, string> = {
  1: 'bg-green-100 text-green-800',
  2: 'bg-lime-100 text-lime-800',
  3: 'bg-yellow-100 text-yellow-800',
  4: 'bg-orange-100 text-orange-800',
  5: 'bg-red-100 text-red-800',
}

export function SeverityChip({ severity }: { severity: number }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${colors[severity] ?? 'bg-gray-100 text-gray-700'}`}>
      {severity}/5
    </span>
  )
}
