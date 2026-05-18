import React from 'react'
import type { Role } from '../types'

const colors: Record<Role, string> = {
  ADMIN: 'bg-purple-100 text-purple-800',
  ENGINEER: 'bg-blue-100 text-blue-800',
  VIEWER: 'bg-gray-100 text-gray-700',
}

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${colors[role]}`}>
      {role}
    </span>
  )
}
