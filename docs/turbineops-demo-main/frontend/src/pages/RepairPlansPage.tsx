import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageLayout } from '../components/PageLayout'
import { PriorityBadge } from '../components/PriorityBadge'
import { Toast } from '../components/Toast'
import { Spinner } from '../components/Spinner'
import { useSSE } from '../hooks/useSSE'
import { getRepairPlans } from '../api/repairPlans'
import type { Priority, SSEPlanEvent } from '../types'
import type { RepairPlanWithInspection } from '../api/repairPlans'

export function RepairPlansPage() {
  const navigate = useNavigate()
  const [plans, setPlans] = useState<RepairPlanWithInspection[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [priorityFilter, setPriorityFilter] = useState<Priority | ''>('')
  const [toast, setToast] = useState<string | null>(null)
  const [highlighted, setHighlighted] = useState<string | null>(null)

  const load = () =>
    getRepairPlans()
      .then(setPlans)
      .catch(() => setError('Failed to load repair plans.'))
      .finally(() => setLoading(false))

  useEffect(() => { load() }, [])

  useSSE((event: SSEPlanEvent) => {
    setToast(`New repair plan — Priority: ${event.priority}, Cost: $${event.total.toLocaleString()}`)
    setHighlighted(event.inspectionId)
    getRepairPlans().then(setPlans).catch(() => {})
    setTimeout(() => setHighlighted(null), 3000)
  })

  const filtered = priorityFilter ? plans.filter((p) => p.priority === priorityFilter) : plans

  return (
    <PageLayout title="Repair Plans">
      {toast && <Toast message={toast} type="success" onClose={() => setToast(null)} />}

      <div className="flex gap-2 mb-4">
        {(['', 'HIGH', 'MEDIUM', 'LOW'] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPriorityFilter(p)}
            className={`btn text-sm px-3 py-1.5 ${priorityFilter === p ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'}`}
          >
            {p || 'All'}
          </button>
        ))}
      </div>

      {loading ? <Spinner /> : error ? (
        <p className="text-red-600 text-sm">{error}</p>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="table-th">Turbine</th>
                <th className="table-th">Inspection Date</th>
                <th className="table-th">Priority</th>
                <th className="table-th">Total Cost</th>
                <th className="table-th">Generated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 && (
                <tr><td colSpan={5} className="table-td text-center text-gray-400 py-8">No repair plans found.</td></tr>
              )}
              {filtered.map((plan) => (
                <tr
                  key={plan.id}
                  className={`hover:bg-gray-50 cursor-pointer transition-colors ${highlighted === plan.inspectionId ? 'bg-green-50 ring-1 ring-green-300' : ''}`}
                  onClick={() => navigate(`/inspections/${plan.inspectionId}`)}
                >
                  <td className="table-td font-medium">{plan.inspection.turbine?.name ?? '—'}</td>
                  <td className="table-td">{new Date(plan.inspection.date).toLocaleDateString()}</td>
                  <td className="table-td"><PriorityBadge priority={plan.priority} /></td>
                  <td className="table-td font-semibold">${plan.totalEstimatedCost.toLocaleString()}</td>
                  <td className="table-td text-gray-500 text-xs">{new Date(plan.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageLayout>
  )
}
