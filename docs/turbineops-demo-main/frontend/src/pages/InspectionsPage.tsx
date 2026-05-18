import React, { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageLayout } from '../components/PageLayout'
import { PriorityBadge } from '../components/PriorityBadge'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Modal } from '../components/Modal'
import { Spinner } from '../components/Spinner'
import { useAuth } from '../context/AuthContext'
import { getInspections, createInspection, deleteInspection } from '../api/inspections'
import { getTurbines } from '../api/turbines'
import type { Inspection, Turbine, InspectionFilters, DataSource } from '../types'

interface InspectionForm { date: string; inspectorName: string; dataSource: DataSource; rawPackageUrl: string; turbineId: string }
const emptyForm: InspectionForm = { date: '', inspectorName: '', dataSource: 'DRONE', rawPackageUrl: '', turbineId: '' }

export function InspectionsPage() {
  const { role } = useAuth()
  const navigate = useNavigate()

  const [inspections, setInspections] = useState<Inspection[]>([])
  const [turbines, setTurbines] = useState<Turbine[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filters, setFilters] = useState<InspectionFilters>({})
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<InspectionForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Inspection | null>(null)
  const [deleting, setDeleting] = useState(false)

  const canWrite = role === 'ADMIN' || role === 'ENGINEER'
  const canDelete = role === 'ADMIN'

  const load = useCallback(async (f: InspectionFilters) => {
    setLoading(true)
    try {
      const data = await getInspections(f)
      setInspections(data)
    } catch {
      setError('Failed to load inspections.')
    } finally {
      setLoading(false)
    }
  }, [])

  const turbinesFetched = useRef(false)
  const fetchTurbinesOnce = () => {
    if (turbinesFetched.current) return
    turbinesFetched.current = true
    getTurbines().then(setTurbines).catch(() => {})
  }

  useEffect(() => { load({}) }, [load])

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault()
    load(filters)
  }

  const resetFilters = () => {
    setFilters({})
    load({})
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!form.date) { setFormError('Date is required.'); return }
    if (!form.turbineId) { setFormError('Turbine is required.'); return }
    setSaving(true)
    try {
      const created = await createInspection({ ...form, inspectorName: form.inspectorName || undefined, rawPackageUrl: form.rawPackageUrl || undefined })
      setInspections((prev) => [created, ...prev])
      setShowForm(false)
      setForm(emptyForm)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setFormError(msg ?? 'Failed to create inspection.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteInspection(deleteTarget.id)
      setInspections((prev) => prev.filter((i) => i.id !== deleteTarget.id))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <PageLayout
      title="Inspections"
      actions={canWrite ? <button className="btn-primary" onClick={() => { fetchTurbinesOnce(); setForm(emptyForm); setFormError(''); setShowForm(true) }}>+ New Inspection</button> : undefined}
    >
      {/* Filter bar */}
      <form onSubmit={applyFilters} className="card p-4 mb-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="label">From</label>
          <input className="input w-36" type="date" value={filters.dateFrom ?? ''} onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value || undefined })} />
        </div>
        <div>
          <label className="label">To</label>
          <input className="input w-36" type="date" value={filters.dateTo ?? ''} onChange={(e) => setFilters({ ...filters, dateTo: e.target.value || undefined })} />
        </div>
        <div>
          <label className="label">Turbine</label>
          <select className="input w-44" value={filters.turbineId ?? ''} onFocus={fetchTurbinesOnce} onChange={(e) => setFilters({ ...filters, turbineId: e.target.value || undefined })}>
            <option value="">All</option>
            {turbines.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Data Source</label>
          <select className="input w-32" value={filters.dataSource ?? ''} onChange={(e) => setFilters({ ...filters, dataSource: (e.target.value as DataSource) || '' })}>
            <option value="">All</option>
            <option value="DRONE">DRONE</option>
            <option value="MANUAL">MANUAL</option>
          </select>
        </div>
        <div className="flex gap-2 self-end">
          <button type="submit" className="btn-primary">Filter</button>
          <button type="button" className="btn-secondary" onClick={resetFilters}>Reset</button>
        </div>
      </form>

      {loading ? <Spinner /> : error ? (
        <p className="text-red-600 text-sm">{error}</p>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="table-th">Date</th>
                <th className="table-th">Turbine</th>
                <th className="table-th">Inspector</th>
                <th className="table-th">Data Source</th>
                {(canWrite || canDelete) && <th className="table-th">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {inspections.length === 0 && (
                <tr><td colSpan={6} className="table-td text-center text-gray-400 py-8">No inspections found.</td></tr>
              )}
              {inspections.map((ins) => (
                <tr key={ins.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => navigate(`/inspections/${ins.id}`)}>
                  <td className="table-td font-medium text-brand-600">{new Date(ins.date).toLocaleDateString()}</td>
                  <td className="table-td">{ins.turbine?.name ?? '—'}</td>
                  <td className="table-td">{ins.inspectorName ?? '—'}</td>
                  <td className="table-td">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${ins.dataSource === 'DRONE' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'}`}>
                      {ins.dataSource}
                    </span>
                  </td>
                  {(canWrite || canDelete) && (
                    <td className="table-td" onClick={(e) => e.stopPropagation()}>
                      {canDelete && (
                        <button className="btn-danger text-xs px-2 py-1" onClick={() => setDeleteTarget(ins)}>Delete</button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <Modal title="New Inspection" onClose={() => setShowForm(false)}>
          <form onSubmit={handleSave} className="space-y-4">
            {formError && <p className="text-sm text-red-600">{formError}</p>}
            <div>
              <label className="label">Turbine *</label>
              <select className="input" value={form.turbineId} onChange={(e) => setForm({ ...form, turbineId: e.target.value })} required>
                <option value="">Select turbine…</option>
                {turbines.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Date *</label>
              <input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </div>
            <div>
              <label className="label">Inspector Name</label>
              <input className="input" value={form.inspectorName} onChange={(e) => setForm({ ...form, inspectorName: e.target.value })} />
            </div>
            <div>
              <label className="label">Data Source</label>
              <select className="input" value={form.dataSource} onChange={(e) => setForm({ ...form, dataSource: e.target.value as DataSource })}>
                <option value="DRONE">DRONE</option>
                <option value="MANUAL">MANUAL</option>
              </select>
            </div>
            <div>
              <label className="label">Raw Package URL</label>
              <input className="input" type="url" value={form.rawPackageUrl} onChange={(e) => setForm({ ...form, rawPackageUrl: e.target.value })} />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Creating…' : 'Create'}</button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          message={`Delete inspection from ${new Date(deleteTarget.date).toLocaleDateString()}? This cannot be undone.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
          loading={deleting}
        />
      )}
    </PageLayout>
  )
}
