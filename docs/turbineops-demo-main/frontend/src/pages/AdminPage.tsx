import React, { useEffect, useState } from 'react'
import { PageLayout } from '../components/PageLayout'
import { RoleBadge } from '../components/RoleBadge'
import { Spinner } from '../components/Spinner'
import api from '../api/client'
import type { Turbine, Role } from '../types'

interface SeedUser { name: string; email: string; role: Role }

const SEED_USERS: SeedUser[] = [
  { name: 'Admin User', email: 'admin@example.com', role: 'ADMIN' },
  { name: 'Engineer User', email: 'eng@example.com', role: 'ENGINEER' },
  { name: 'Viewer User', email: 'viewer@example.com', role: 'VIEWER' },
]

interface Stats { turbines: number; inspections: number; plans: number }

export function AdminPage() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get<Turbine[]>('/turbines'),
      api.get<unknown[]>('/inspections'),
      api.get<unknown[]>('/repair-plans'),
    ]).then(([t, ins, plans]) => {
      setStats({ turbines: t.data.length, inspections: ins.data.length, plans: plans.data.length })
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  return (
    <PageLayout title="Admin Panel">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {loading ? <Spinner /> : stats && (
          <>
            {[
              { label: 'Turbines', value: stats.turbines },
              { label: 'Inspections', value: stats.inspections },
              { label: 'Repair Plans', value: stats.plans },
            ].map(({ label, value }) => (
              <div key={label} className="card p-5 text-center">
                <p className="text-3xl font-bold text-brand-700">{value}</p>
                <p className="text-sm text-gray-500 mt-1">{label}</p>
              </div>
            ))}
          </>
        )}
      </div>

      {/* Users */}
      <div className="card overflow-hidden mb-6">
        <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
          <h2 className="text-sm font-semibold text-gray-700">Seeded Users</h2>
        </div>
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="table-th">Name</th>
              <th className="table-th">Email</th>
              <th className="table-th">Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {SEED_USERS.map((u) => (
              <tr key={u.email}>
                <td className="table-td font-medium">{u.name}</td>
                <td className="table-td text-gray-500">{u.email}</td>
                <td className="table-td"><RoleBadge role={u.role} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Developer links */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-3">Developer Tools</h2>
        <div className="flex gap-3">
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="btn-secondary text-sm"
          >
            Swagger / OpenAPI Docs
          </a>
          <a
            href="/graphql"
            target="_blank"
            rel="noreferrer"
            className="btn-secondary text-sm"
          >
            GraphQL Playground
          </a>
        </div>
      </div>
    </PageLayout>
  )
}
