import { describe, it, expect, vi, beforeEach } from 'vitest'
import api from '../../api/client'
import {
  getInspections,
  getInspection,
  createInspection,
  updateInspection,
  deleteInspection,
  type InspectionPayload,
} from '../../api/inspections'
import type { Inspection } from '../../types'

vi.mock('../../api/client')

describe('Inspections API', () => {
  const mockInspection: Inspection = {
    id: 'insp-1',
    date: '2026-05-01',
    inspectorName: 'Jane Doe',
    dataSource: 'DRONE',
    turbineId: 'turbine-1',
    createdAt: '2026-05-01T00:00:00Z',
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getInspections', () => {
    it('fetches all inspections without filters', async () => {
      ;(api.get as any).mockResolvedValue({ data: [mockInspection] })

      const result = await getInspections()

      expect(api.get).toHaveBeenCalledWith('/inspections', { params: {} })
      expect(result).toEqual([mockInspection])
    })

    it('sends dateFrom filter', async () => {
      ;(api.get as any).mockResolvedValue({ data: [mockInspection] })

      await getInspections({ dateFrom: '2026-01-01' })

      expect(api.get).toHaveBeenCalledWith('/inspections', { params: { dateFrom: '2026-01-01' } })
    })

    it('sends dateTo filter', async () => {
      ;(api.get as any).mockResolvedValue({ data: [] })

      await getInspections({ dateTo: '2026-12-31' })

      expect(api.get).toHaveBeenCalledWith('/inspections', { params: { dateTo: '2026-12-31' } })
    })

    it('sends turbineId filter', async () => {
      ;(api.get as any).mockResolvedValue({ data: [mockInspection] })

      await getInspections({ turbineId: 'turbine-1' })

      expect(api.get).toHaveBeenCalledWith('/inspections', { params: { turbineId: 'turbine-1' } })
    })

    it('sends dataSource filter', async () => {
      ;(api.get as any).mockResolvedValue({ data: [mockInspection] })

      await getInspections({ dataSource: 'DRONE' })

      expect(api.get).toHaveBeenCalledWith('/inspections', { params: { dataSource: 'DRONE' } })
    })

    it('sends multiple filters together', async () => {
      ;(api.get as any).mockResolvedValue({ data: [mockInspection] })

      await getInspections({ dateFrom: '2026-01-01', turbineId: 'turbine-1', dataSource: 'MANUAL' })

      expect(api.get).toHaveBeenCalledWith('/inspections', {
        params: { dateFrom: '2026-01-01', turbineId: 'turbine-1', dataSource: 'MANUAL' },
      })
    })

    it('omits empty-string dataSource filter', async () => {
      ;(api.get as any).mockResolvedValue({ data: [] })

      await getInspections({ dataSource: '' })

      expect(api.get).toHaveBeenCalledWith('/inspections', { params: {} })
    })
  })

  describe('getInspection', () => {
    it('fetches a single inspection by id', async () => {
      ;(api.get as any).mockResolvedValue({ data: mockInspection })

      const result = await getInspection('insp-1')

      expect(api.get).toHaveBeenCalledWith('/inspections/insp-1')
      expect(result).toEqual(mockInspection)
    })
  })

  describe('createInspection', () => {
    it('creates a new inspection', async () => {
      const payload: InspectionPayload = {
        date: '2026-05-10',
        inspectorName: 'John Smith',
        dataSource: 'MANUAL',
        turbineId: 'turbine-2',
      }
      ;(api.post as any).mockResolvedValue({ data: { ...mockInspection, ...payload } })

      const result = await createInspection(payload)

      expect(api.post).toHaveBeenCalledWith('/inspections', payload)
      expect(result).toEqual(expect.objectContaining(payload))
    })

    it('creates inspection with rawPackageUrl', async () => {
      const payload: InspectionPayload = {
        date: '2026-05-10',
        dataSource: 'DRONE',
        rawPackageUrl: 'https://storage.example.com/pkg.zip',
        turbineId: 'turbine-1',
      }
      ;(api.post as any).mockResolvedValue({ data: { ...mockInspection, ...payload } })

      const result = await createInspection(payload)

      expect(result.rawPackageUrl).toBe('https://storage.example.com/pkg.zip')
    })
  })

  describe('updateInspection', () => {
    it('updates an inspection', async () => {
      const updates: Partial<InspectionPayload> = { inspectorName: 'Updated Name' }
      ;(api.put as any).mockResolvedValue({ data: { ...mockInspection, ...updates } })

      const result = await updateInspection('insp-1', updates)

      expect(api.put).toHaveBeenCalledWith('/inspections/insp-1', updates)
      expect(result.inspectorName).toBe('Updated Name')
    })
  })

  describe('deleteInspection', () => {
    it('deletes an inspection', async () => {
      ;(api.delete as any).mockResolvedValue({})

      await deleteInspection('insp-1')

      expect(api.delete).toHaveBeenCalledWith('/inspections/insp-1')
    })
  })
})
