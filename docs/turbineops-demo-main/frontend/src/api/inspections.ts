import api from './client'
import type { Inspection, InspectionFilters, DataSource } from '../types'

export interface InspectionPayload {
  date: string
  inspectorName?: string
  dataSource: DataSource
  rawPackageUrl?: string
  turbineId: string
}

export const getInspections = (filters?: InspectionFilters) => {
  const params: Record<string, string> = {}
  if (filters?.dateFrom) params.dateFrom = filters.dateFrom
  if (filters?.dateTo) params.dateTo = filters.dateTo
  if (filters?.turbineId) params.turbineId = filters.turbineId
  if (filters?.dataSource) params.dataSource = filters.dataSource
  return api.get<Inspection[]>('/inspections', { params }).then((r) => r.data)
}

export const getInspection = (id: string) =>
  api.get<Inspection>(`/inspections/${id}`).then((r) => r.data)

export const createInspection = (data: InspectionPayload) =>
  api.post<Inspection>('/inspections', data).then((r) => r.data)

export const updateInspection = (id: string, data: Partial<InspectionPayload>) =>
  api.put<Inspection>(`/inspections/${id}`, data).then((r) => r.data)

export const deleteInspection = (id: string) => api.delete(`/inspections/${id}`)
