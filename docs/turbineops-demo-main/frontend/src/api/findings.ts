import api from './client'
import type { Finding, FindingCategory } from '../types'

export interface FindingPayload {
  category: FindingCategory
  severity: number
  estimatedCost: number
  notes?: string
}

export const getFindings = (inspectionId: string, search?: string) => {
  const params = search ? { search } : {}
  return api
    .get<Finding[]>(`/inspections/${inspectionId}/findings`, { params })
    .then((r) => r.data)
}

export const createFinding = (inspectionId: string, data: FindingPayload) =>
  api.post<Finding>(`/inspections/${inspectionId}/findings`, data).then((r) => r.data)

export const updateFinding = (id: string, data: Partial<FindingPayload>) =>
  api.put<Finding>(`/findings/${id}`, data).then((r) => r.data)

export const deleteFinding = (id: string) => api.delete(`/findings/${id}`)
