export type Role = 'ADMIN' | 'ENGINEER' | 'VIEWER'

export interface User {
  id: string
  name: string
  email: string
  role: Role
}

export interface AuthState {
  token: string | null
  user: User | null
}

export interface Turbine {
  id: string
  name: string
  manufacturer?: string
  mwRating?: number
  lat?: number
  lng?: number
  createdAt: string
}

export type DataSource = 'DRONE' | 'MANUAL'

export interface Inspection {
  id: string
  date: string
  inspectorName?: string
  dataSource: DataSource
  rawPackageUrl?: string
  turbineId: string
  turbine?: Turbine
  findings?: Finding[]
  repairPlan?: RepairPlan | null
  createdAt: string
}

export type FindingCategory = 'BLADE_DAMAGE' | 'LIGHTNING' | 'EROSION' | 'UNKNOWN'

export interface Finding {
  id: string
  category: FindingCategory
  severity: number
  estimatedCost: number
  notes?: string
  inspectionId: string
  createdAt: string
}

export type Priority = 'HIGH' | 'MEDIUM' | 'LOW'

export interface RepairPlan {
  id: string
  inspectionId: string
  priority: Priority
  totalEstimatedCost: number
  snapshotJson: Finding[]
  createdAt: string
}

export interface InspectionFilters {
  dateFrom?: string
  dateTo?: string
  turbineId?: string
  dataSource?: DataSource | ''
}

export interface SSEPlanEvent {
  inspectionId: string
  priority: Priority
  total: number
  at: string
}
