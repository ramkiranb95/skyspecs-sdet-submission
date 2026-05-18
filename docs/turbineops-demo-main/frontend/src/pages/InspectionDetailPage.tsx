import React, { useEffect, useState, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { PageLayout } from '../components/PageLayout'
import { Modal } from '../components/Modal'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { SeverityChip } from '../components/SeverityChip'
import { PriorityBadge } from '../components/PriorityBadge'
import { Toast } from '../components/Toast'
import { Spinner } from '../components/Spinner'
import { useAuth } from '../context/AuthContext'
import { useSSE } from '../hooks/useSSE'
import { getInspection } from '../api/inspections'
import { getFindings, createFinding, updateFinding, deleteFinding } from '../api/findings'
import { getRepairPlan, generateRepairPlan } from '../api/repairPlans'
import type { Inspection, Finding, RepairPlan, FindingCategory, SSEPlanEvent } from '../types'

interface FindingForm { category: FindingCategory; severity: string; estimatedCost: string; notes: string }
const emptyFindingForm: FindingForm = { category: 'BLADE_DAMAGE', severity: '1', estimatedCost: '', notes: '' }

const CATEGORIES: FindingCategory[] = ['BLADE_DAMAGE', 'LIGHTNING', 'EROSION', 'UNKNOWN']

function bladeCrackWarning(form: FindingForm): boolean {
  return form.category === 'BLADE_DAMAGE' && form.notes.toLowerCase().includes('crack') && Number(form.severity) < 4
}

export function InspectionDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { role } = useAuth()

  const [inspection, setInspection] = useState<Inspection | null>(null)
  const [findings, setFindings] = useState<Finding[]>([])
  const [plan, setPlan] = useState<RepairPlan | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)

  const [showFindingForm, setShowFindingForm] = useState(false)
  const [editFinding, setEditFinding] = useState<Finding | null>(null)
  const [findingForm, setFindingForm] = useState<FindingForm>(emptyFindingForm)
  const [savingFinding, setSavingFinding] = useState(false)
  const [findingError, setFindingError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState<Finding | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [generatingPlan, setGeneratingPlan] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const canWrite = role === 'ADMIN' || role === 'ENGINEER'
  const canDelete = role === 'ADMIN'

  const loadFindings = useCallback(async (q?: string) => {
    if (!id) return
    setSearching(true)
    try {
      const data = await getFindings(id, q)
      setFindings(data)
    } finally {
      setSearching(false)
    }
  }, [id])

  useEffect(() => {
    if (!id) return
    Promise.all([
      getInspection(id),
      getFindings(id),
      getRepairPlan(id).catch(() => null),
    ]).then(([ins, fin, pl]) => {
      setInspection(ins)
      setFindings(fin)
      setPlan(pl)
    }).catch(() => setError('Failed to load inspection.'))
      .finally(() => setLoading(false))
  }, [id])

  useSSE((event: SSEPlanEvent) => {
    if (event.inspectionId === id) {
      setToast(`Repair plan generated — Priority: ${event.priority}, Cost: $${event.total.toLocaleString()}`)
      getRepairPlan(id!).then(setPlan).catch(() => {})
    }
  })

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    loadFindings(search || undefined)
  }

  const openCreateFinding = () => {
    setFindingForm(emptyFindingForm)
    setEditFinding(null)
    setFindingError('')
    setShowFindingForm(true)
  }

  const openEditFinding = (f: Finding) => {
    setFindingForm({ category: f.category, severity: String(f.severity), estimatedCost: String(f.estimatedCost), notes: f.notes ?? '' })
    setEditFinding(f)
    setFindingError('')
    setShowFindingForm(true)
  }

  const handleSaveFinding = async (e: React.FormEvent) => {
    e.preventDefault()
    setFindingError('')
    const severity = Number(findingForm.severity)
    const cost = Number(findingForm.estimatedCost)
    if (!cost || cost < 0) { setFindingError('Estimated cost is required.'); return }
    if (severity < 1 || severity > 5) { setFindingError('Severity must be 1–5.'); return }
    setSavingFinding(true)
    try {
      const payload = { category: findingForm.category, severity, estimatedCost: cost, notes: findingForm.notes || undefined }
      if (editFinding) {
        const updated = await updateFinding(editFinding.id, payload)
        setFindings((prev) => prev.map((f) => f.id === updated.id ? updated : f))
      } else {
        const created = await createFinding(id!, payload)
        setFindings((prev) => [...prev, created])
      }
      setShowFindingForm(false)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setFindingError(msg ?? 'Failed to save finding.')
    } finally {
      setSavingFinding(false)
    }
  }

  const handleDeleteFinding = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteFinding(deleteTarget.id)
      setFindings((prev) => prev.filter((f) => f.id !== deleteTarget.id))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const handleGeneratePlan = async () => {
    if (!id) return
    setGeneratingPlan(true)
    try {
      const newPlan = await generateRepairPlan(id)
      setPlan(newPlan)
      setToast(`Repair plan generated — Priority: ${newPlan.priority}`)
    } catch {
      setToast('Failed to generate repair plan.')
    } finally {
      setGeneratingPlan(false)
    }
  }

  if (loading) return <PageLayout><Spinner /></PageLayout>
  if (error || !inspection) return <PageLayout><p className="text-red-600">{error || 'Not found.'}</p></PageLayout>

  return (
    <PageLayout>
      {toast && <Toast message={toast} type="success" onClose={() => setToast(null)} />}

      <div className="mb-4 text-sm text-gray-500">
        <Link to="/inspections" className="text-brand-600 hover:underline">Inspections</Link>
        <span className="mx-2">›</span>
        <span>{new Date(inspection.date).toLocaleDateString()}</span>
      </div>

      {/* Inspection card */}
      <div className="card p-5 mb-6">
        <h1 className="text-xl font-bold text-gray-900 mb-3">Inspection — {new Date(inspection.date).toLocaleDateString()}</h1>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div><span className="text-gray-500">Turbine</span><p className="font-medium">{inspection.turbine?.name ?? '—'}</p></div>
          <div><span className="text-gray-500">Inspector</span><p className="font-medium">{inspection.inspectorName ?? '—'}</p></div>
          <div><span className="text-gray-500">Data Source</span>
            <p><span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${inspection.dataSource === 'DRONE' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'}`}>{inspection.dataSource}</span></p>
          </div>
          <div><span className="text-gray-500">Raw Package</span>
            <p className="font-medium truncate">{inspection.rawPackageUrl ? <a href={inspection.rawPackageUrl} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">Link</a> : '—'}</p>
          </div>
        </div>
      </div>

      {/* Findings */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-gray-800">Findings ({findings.length})</h2>
          {canWrite && <button className="btn-primary" onClick={openCreateFinding}>+ Add Finding</button>}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex gap-2 mb-3">
          <input
            className="input flex-1"
            placeholder="Search notes…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="btn-secondary">Search</button>
          {search && <button type="button" className="btn-secondary" onClick={() => { setSearch(''); loadFindings() }}>Clear</button>}
        </form>

        {searching ? <Spinner /> : (
          <div className="card overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="table-th">Category</th>
                  <th className="table-th">Severity</th>
                  <th className="table-th">Est. Cost</th>
                  <th className="table-th">Notes</th>
                  {(canWrite || canDelete) && <th className="table-th">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {findings.length === 0 && (
                  <tr><td colSpan={5} className="table-td text-center text-gray-400 py-8">No findings.</td></tr>
                )}
                {findings.map((f) => (
                  <tr key={f.id}>
                    <td className="table-td">
                      <span className="inline-flex rounded px-2 py-0.5 text-xs font-semibold bg-gray-100 text-gray-700">{f.category}</span>
                    </td>
                    <td className="table-td"><SeverityChip severity={f.severity} /></td>
                    <td className="table-td">${f.estimatedCost.toLocaleString()}</td>
                    <td className="table-td max-w-xs truncate">{f.notes ?? '—'}</td>
                    {(canWrite || canDelete) && (
                      <td className="table-td">
                        <div className="flex gap-2">
                          {canWrite && <button className="btn-secondary text-xs px-2 py-1" onClick={() => openEditFinding(f)}>Edit</button>}
                          {canDelete && <button className="btn-danger text-xs px-2 py-1" onClick={() => setDeleteTarget(f)}>Delete</button>}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Repair Plan */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-gray-800">Repair Plan</h2>
          {canWrite && (
            <button className="btn-primary" onClick={handleGeneratePlan} disabled={generatingPlan}>
              {generatingPlan ? 'Generating…' : plan ? 'Regenerate Plan' : 'Generate Plan'}
            </button>
          )}
        </div>

        {plan ? (
          <div className="card p-5">
            <div className="flex items-center gap-3 mb-4">
              <PriorityBadge priority={plan.priority} />
              <span className="text-sm text-gray-600">Total Cost: <strong>${plan.totalEstimatedCost.toLocaleString()}</strong></span>
              <span className="text-xs text-gray-400 ml-auto">Generated {new Date(plan.createdAt).toLocaleString()}</span>
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Findings Snapshot</p>
              <div className="space-y-2">
                {(plan.snapshotJson as Finding[]).map((f, i) => (
                  <div key={i} className="flex items-center gap-3 text-sm bg-gray-50 rounded px-3 py-2">
                    <span className="text-xs font-semibold bg-gray-200 text-gray-700 rounded px-1.5 py-0.5">{f.category}</span>
                    <SeverityChip severity={f.severity} />
                    <span className="text-gray-600">${f.estimatedCost.toLocaleString()}</span>
                    {f.notes && <span className="text-gray-500 truncate">{f.notes}</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="card p-6 text-center text-gray-400 text-sm">
            {canWrite ? 'No repair plan yet. Click "Generate Plan" to create one.' : 'No repair plan generated yet.'}
          </div>
        )}
      </div>

      {/* Finding form modal */}
      {showFindingForm && (
        <Modal title={editFinding ? 'Edit Finding' : 'Add Finding'} onClose={() => setShowFindingForm(false)}>
          <form onSubmit={handleSaveFinding} className="space-y-4">
            {findingError && <p className="text-sm text-red-600">{findingError}</p>}
            {bladeCrackWarning(findingForm) && (
              <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-800">
                ⚠ BLADE_DAMAGE with "crack" in notes requires severity ≥ 4. Please increase severity.
              </div>
            )}
            <div>
              <label className="label">Category</label>
              <select className="input" value={findingForm.category} onChange={(e) => setFindingForm({ ...findingForm, category: e.target.value as FindingCategory })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Severity (1–5)</label>
              <input className="input" type="number" min="1" max="5" value={findingForm.severity} onChange={(e) => setFindingForm({ ...findingForm, severity: e.target.value })} />
            </div>
            <div>
              <label className="label">Estimated Cost ($) *</label>
              <input className="input" type="number" min="0" step="0.01" value={findingForm.estimatedCost} onChange={(e) => setFindingForm({ ...findingForm, estimatedCost: e.target.value })} required />
            </div>
            <div>
              <label className="label">Notes</label>
              <textarea className="input h-20 resize-none" value={findingForm.notes} onChange={(e) => setFindingForm({ ...findingForm, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setShowFindingForm(false)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={savingFinding}>{savingFinding ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          message="Delete this finding? This cannot be undone."
          onConfirm={handleDeleteFinding}
          onCancel={() => setDeleteTarget(null)}
          loading={deleting}
        />
      )}
    </PageLayout>
  )
}
