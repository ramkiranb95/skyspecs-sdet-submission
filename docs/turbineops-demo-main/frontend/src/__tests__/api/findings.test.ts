import { describe, it, expect, vi, beforeEach } from 'vitest'
import api from '../../api/client'
import {
  getFindings,
  createFinding,
  updateFinding,
  deleteFinding,
  type FindingPayload,
} from '../../api/findings'
import type { Finding } from '../../types'

vi.mock('../../api/client')

describe('Findings API', () => {
  const mockFinding: Finding = {
    id: 'finding-1',
    category: 'BLADE_DAMAGE',
    severity: 4,
    estimatedCost: 12000,
    notes: 'Leading edge erosion',
    inspectionId: 'insp-1',
    createdAt: '2026-05-01T00:00:00Z',
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getFindings', () => {
    it('fetches findings for an inspection', async () => {
      ;(api.get as any).mockResolvedValue({ data: [mockFinding] })

      const result = await getFindings('insp-1')

      expect(api.get).toHaveBeenCalledWith('/inspections/insp-1/findings', { params: {} })
      expect(result).toEqual([mockFinding])
    })

    it('includes search param when provided', async () => {
      ;(api.get as any).mockResolvedValue({ data: [mockFinding] })

      await getFindings('insp-1', 'blade')

      expect(api.get).toHaveBeenCalledWith('/inspections/insp-1/findings', {
        params: { search: 'blade' },
      })
    })
  })

  describe('createFinding', () => {
    it('creates a finding for an inspection', async () => {
      const payload: FindingPayload = {
        category: 'EROSION',
        severity: 3,
        estimatedCost: 8000,
      }
      ;(api.post as any).mockResolvedValue({ data: { ...mockFinding, ...payload } })

      const result = await createFinding('insp-1', payload)

      expect(api.post).toHaveBeenCalledWith('/inspections/insp-1/findings', payload)
      expect(result.category).toBe('EROSION')
    })

    it('creates a finding with notes', async () => {
      const payload: FindingPayload = {
        category: 'LIGHTNING',
        severity: 5,
        estimatedCost: 25000,
        notes: 'Severe strike at tip',
      }
      ;(api.post as any).mockResolvedValue({ data: { ...mockFinding, ...payload } })

      const result = await createFinding('insp-1', payload)

      expect(result.notes).toBe('Severe strike at tip')
    })
  })

  describe('updateFinding', () => {
    it('updates a finding', async () => {
      const updates: Partial<FindingPayload> = { severity: 2, estimatedCost: 5000 }
      ;(api.put as any).mockResolvedValue({ data: { ...mockFinding, ...updates } })

      const result = await updateFinding('finding-1', updates)

      expect(api.put).toHaveBeenCalledWith('/findings/finding-1', updates)
      expect(result.severity).toBe(2)
      expect(result.estimatedCost).toBe(5000)
    })
  })

  describe('deleteFinding', () => {
    it('deletes a finding', async () => {
      ;(api.delete as any).mockResolvedValue({})

      await deleteFinding('finding-1')

      expect(api.delete).toHaveBeenCalledWith('/findings/finding-1')
    })
  })
})
