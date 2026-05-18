import { describe, it, expect, vi, beforeEach } from 'vitest'
import api from '../../api/client'
import { getRepairPlans, getRepairPlan, generateRepairPlan } from '../../api/repairPlans'
import type { RepairPlan } from '../../types'

vi.mock('../../api/client')

describe('Repair Plans API', () => {
  const mockRepairPlan: RepairPlan = {
    id: 'plan-1',
    inspectionId: 'insp-1',
    priority: 'HIGH',
    totalEstimatedCost: 45000,
    snapshotJson: [],
    createdAt: '2026-05-01T00:00:00Z',
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getRepairPlans', () => {
    it('fetches all repair plans', async () => {
      ;(api.get as any).mockResolvedValue({ data: [mockRepairPlan] })

      const result = await getRepairPlans()

      expect(api.get).toHaveBeenCalledWith('/repair-plans')
      expect(result).toEqual([mockRepairPlan])
    })

    it('returns empty array when no plans exist', async () => {
      ;(api.get as any).mockResolvedValue({ data: [] })

      const result = await getRepairPlans()

      expect(result).toEqual([])
    })
  })

  describe('getRepairPlan', () => {
    it('fetches a single repair plan by inspection id', async () => {
      ;(api.get as any).mockResolvedValue({ data: mockRepairPlan })

      const result = await getRepairPlan('insp-1')

      expect(api.get).toHaveBeenCalledWith('/repair-plans/insp-1')
      expect(result).toEqual(mockRepairPlan)
    })
  })

  describe('generateRepairPlan', () => {
    it('generates a repair plan for an inspection', async () => {
      ;(api.post as any).mockResolvedValue({ data: mockRepairPlan })

      const result = await generateRepairPlan('insp-1')

      expect(api.post).toHaveBeenCalledWith('/repair-plans/insp-1/generate')
      expect(result).toEqual(mockRepairPlan)
    })

    it('returns the generated plan with correct priority', async () => {
      const mediumPlan = { ...mockRepairPlan, priority: 'MEDIUM' as const, totalEstimatedCost: 10000 }
      ;(api.post as any).mockResolvedValue({ data: mediumPlan })

      const result = await generateRepairPlan('insp-2')

      expect(result.priority).toBe('MEDIUM')
      expect(result.totalEstimatedCost).toBe(10000)
    })
  })
})
