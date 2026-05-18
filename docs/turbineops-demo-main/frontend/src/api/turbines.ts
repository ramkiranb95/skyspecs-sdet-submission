import api from './client'
import type { Turbine } from '../types'

export interface TurbinePayload {
  name: string
  manufacturer?: string
  mwRating?: number
  lat?: number
  lng?: number
}

export const getTurbines = () => api.get<Turbine[]>('/turbines').then((r) => r.data)
export const getTurbine = (id: string) => api.get<Turbine>(`/turbines/${id}`).then((r) => r.data)
export const createTurbine = (data: TurbinePayload) => api.post<Turbine>('/turbines', data).then((r) => r.data)
export const updateTurbine = (id: string, data: Partial<TurbinePayload>) =>
  api.put<Turbine>(`/turbines/${id}`, data).then((r) => r.data)
export const deleteTurbine = (id: string) => api.delete(`/turbines/${id}`)
