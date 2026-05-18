import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageLayout } from '../components/PageLayout'
import { Modal } from '../components/Modal'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Spinner } from '../components/Spinner'
import { useAuth } from '../context/AuthContext'
import { getTurbines, createTurbine, updateTurbine, deleteTurbine } from '../api/turbines'
import type { Turbine } from '../types'

interface FormState {
  name: string
  manufacturer: string
  mwRating: string
  lat: string
  lng: string
}

const emptyForm: FormState = { name: '', manufacturer: '', mwRating: '', lat: '', lng: '' }

export function TurbinesPage() {
  const { role } = useAuth()
  const navigate = useNavigate()
  const [turbines, setTurbines] = useState<Turbine[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [editTarget, setEditTarget] = useState<Turbine | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState<Turbine | null>(null)
  const [deleting, setDeleting] = useState(false)

  const canWrite = role === 'ADMIN' || role === 'ENGINEER'
  const canDelete = role === 'ADMIN'

  const load = async () => {
    try {
      const data = await getTurbines()
      setTurbines(data)
    } catch {
      setError('Failed to load turbines.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const openCreate = () => { setForm(emptyForm); setEditTarget(null); setFormError(''); setShowForm(true) }
  const openEdit = (t: Turbine) => {
    setForm({ name: t.name, manufacturer: t.manufacturer ?? '', mwRating: t.mwRating?.toString() ?? '', lat: t.lat?.toString() ?? '', lng: t.lng?.toString() ?? '' })
    setEditTarget(t)
    setFormError('')
    setShowForm(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!form.name.trim()) { setFormError('Name is required.'); return }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        manufacturer: form.manufacturer || undefined,
        mwRating: form.mwRating ? Number(form.mwRating) : undefined,
        lat: form.lat ? Number(form.lat) : undefined,
        lng: form.lng ? Number(form.lng) : undefined,
      }
      if (editTarget) {
        const updated = await updateTurbine(editTarget.id, payload)
        setTurbines((prev) => prev.map((t) => t.id === updated.id ? updated : t))
      } else {
        const created = await createTurbine(payload)
        setTurbines((prev) => [created, ...prev])
      }
      setShowForm(false)
    } catch {
      setFormError('Failed to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteTurbine(deleteTarget.id)
      setTurbines((prev) => prev.filter((t) => t.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch {
      setDeleting(false)
    }
  }

  return (
    <PageLayout
      title="Turbines"
      actions={canWrite ? <button className="btn-primary" onClick={openCreate}>+ Add Turbine</button> : undefined}
    >
      {loading ? <Spinner /> : error ? (
        <p className="text-red-600 text-sm">{error}</p>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="table-th">Name</th>
                <th className="table-th">Manufacturer</th>
                <th className="table-th">MW Rating</th>
                <th className="table-th">Location (lat, lng)</th>
                <th className="table-th">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {turbines.length === 0 && (
                <tr><td colSpan={5} className="table-td text-center text-gray-400 py-8">No turbines yet.</td></tr>
              )}
              {turbines.map((t) => (
                <tr key={t.id} className="hover:bg-gray-50">
                  <td className="table-td">
                    <button onClick={() => navigate(`/turbines/${t.id}`)} className="text-brand-600 hover:underline font-medium">
                      {t.name}
                    </button>
                  </td>
                  <td className="table-td">{t.manufacturer ?? '—'}</td>
                  <td className="table-td">{t.mwRating != null ? `${t.mwRating} MW` : '—'}</td>
                  <td className="table-td">{t.lat != null && t.lng != null ? `${t.lat}, ${t.lng}` : '—'}</td>
                  <td className="table-td">
                    <div className="flex gap-2">
                      {canWrite && (
                        <button className="btn-secondary text-xs px-2 py-1" onClick={() => openEdit(t)}>Edit</button>
                      )}
                      {canDelete && (
                        <button className="btn-danger text-xs px-2 py-1" onClick={() => setDeleteTarget(t)}>Delete</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <Modal title={editTarget ? 'Edit Turbine' : 'Add Turbine'} onClose={() => setShowForm(false)}>
          <form onSubmit={handleSave} className="space-y-4">
            {formError && <p className="text-sm text-red-600">{formError}</p>}
            <div>
              <label className="label">Name *</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Manufacturer</label>
              <input className="input" value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} />
            </div>
            <div>
              <label className="label">MW Rating</label>
              <input className="input" type="number" step="0.1" value={form.mwRating} onChange={(e) => setForm({ ...form, mwRating: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Latitude</label>
                <input className="input" type="number" step="any" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} />
              </div>
              <div>
                <label className="label">Longitude</label>
                <input className="input" type="number" step="any" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          message={`Delete turbine "${deleteTarget.name}"? This cannot be undone.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
          loading={deleting}
        />
      )}
    </PageLayout>
  )
}
