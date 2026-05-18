import React, { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { PageLayout } from '../components/PageLayout'
import { Modal } from '../components/Modal'
import { Spinner } from '../components/Spinner'
import { useAuth } from '../context/AuthContext'
import { getTurbine } from '../api/turbines'
import { getInspections, createInspection } from '../api/inspections'
import type { Turbine, Inspection, DataSource } from '../types'

interface InspectionForm {
  date: string
  inspectorName: string
  dataSource: DataSource
  rawPackageUrl: string
}

const emptyForm: InspectionForm = { date: '', inspectorName: '', dataSource: 'DRONE', rawPackageUrl: '' }

export function TurbineDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { role } = useAuth()

  const [turbine, setTurbine] = useState<Turbine | null>(null)
  const [inspections, setInspections] = useState<Inspection[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<InspectionForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const canWrite = role === 'ADMIN' || role === 'ENGINEER'

  useEffect(() => {
    if (!id) return
    Promise.all([getTurbine(id), getInspections({ turbineId: id })])
      .then(([t, ins]) => { setTurbine(t); setInspections(ins) })
      .catch(() => setError('Failed to load turbine.'))
      .finally(() => setLoading(false))
  }, [id])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!form.date) { setFormError('Date is required.'); return }
    setSaving(true)
    try {
      const created = await createInspection({
        date: form.date,
        inspectorName: form.inspectorName || undefined,
        dataSource: form.dataSource,
        rawPackageUrl: form.rawPackageUrl || undefined,
        turbineId: id!,
      })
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

  if (loading) return <PageLayout><Spinner /></PageLayout>
  if (error || !turbine) return <PageLayout><p className="text-red-600 text-sm">{error || 'Turbine not found.'}</p></PageLayout>

  return (
    <PageLayout>
      <div className="mb-4 text-sm text-gray-500">
        <Link to="/turbines" className="text-brand-600 hover:underline">Turbines</Link>
        <span className="mx-2">›</span>
        <span>{turbine.name}</span>
      </div>

      <div className="card p-5 mb-6">
        <h1 className="text-xl font-bold text-gray-900 mb-3">{turbine.name}</h1>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div><span className="text-gray-500">Manufacturer</span><p className="font-medium">{turbine.manufacturer ?? '—'}</p></div>
          <div><span className="text-gray-500">MW Rating</span><p className="font-medium">{turbine.mwRating != null ? `${turbine.mwRating} MW` : '—'}</p></div>
          <div><span className="text-gray-500">Latitude</span><p className="font-medium">{turbine.lat ?? '—'}</p></div>
          <div><span className="text-gray-500">Longitude</span><p className="font-medium">{turbine.lng ?? '—'}</p></div>
        </div>
      </div>

      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold text-gray-800">Inspections ({inspections.length})</h2>
        {canWrite && (
          <button className="btn-primary" onClick={() => { setForm(emptyForm); setFormError(''); setShowForm(true) }}>
            + New Inspection
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="table-th">Date</th>
              <th className="table-th">Inspector</th>
              <th className="table-th">Data Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {inspections.length === 0 && (
              <tr><td colSpan={3} className="table-td text-center text-gray-400 py-8">No inspections yet.</td></tr>
            )}
            {inspections.map((ins) => (
              <tr
                key={ins.id}
                className="hover:bg-gray-50 cursor-pointer"
                onClick={() => navigate(`/inspections/${ins.id}`)}
              >
                <td className="table-td text-brand-600 font-medium">{new Date(ins.date).toLocaleDateString()}</td>
                <td className="table-td">{ins.inspectorName ?? '—'}</td>
                <td className="table-td">
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${ins.dataSource === 'DRONE' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'}`}>
                    {ins.dataSource}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <Modal title="New Inspection" onClose={() => setShowForm(false)}>
          <form onSubmit={handleSave} className="space-y-4">
            {formError && <p className="text-sm text-red-600">{formError}</p>}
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
    </PageLayout>
  )
}
