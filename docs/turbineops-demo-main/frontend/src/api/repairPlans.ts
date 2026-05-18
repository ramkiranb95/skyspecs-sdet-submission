import api from './client'
import type { RepairPlan, Inspection, Turbine } from '../types'

export interface RepairPlanWithInspection extends RepairPlan {
  inspection: Inspection & { turbine: Turbine }
}

export const getRepairPlans = () =>
  api.get<RepairPlanWithInspection[]>('/repair-plans').then((r) => r.data)

export const getRepairPlan = (inspectionId: string) =>
  api.get<RepairPlan>(`/repair-plans/${inspectionId}`).then((r) => r.data)

export const generateRepairPlan = (inspectionId: string) =>
  api.post<RepairPlan>(`/repair-plans/${inspectionId}/generate`).then((r) => r.data)
