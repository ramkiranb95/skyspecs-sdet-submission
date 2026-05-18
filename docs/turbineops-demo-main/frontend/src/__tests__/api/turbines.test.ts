import { describe, it, expect, vi, beforeEach } from 'vitest'
import api from '../../api/client'
import { getTurbines, getTurbine, createTurbine, updateTurbine, deleteTurbine, type TurbinePayload } from '../../api/turbines'
import type { Turbine } from '../../types'

vi.mock('../../api/client')

describe('Turbines API', () => {
  const mockTurbine: Turbine = {
    id: '1',
    name: 'WT-001',
    manufacturer: 'Siemens',
    mwRating: 12,
    lat: 51.5074,
    lng: -0.1278,
    createdAt: '2026-05-11T00:00:00Z',
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getTurbines', () => {
    it('fetches all turbines', async () => {
      const mockData = [mockTurbine]
      ;(api.get as any).mockResolvedValue({ data: mockData })

      const result = await getTurbines()

      expect(api.get).toHaveBeenCalledWith('/turbines')
      expect(result).toEqual(mockData)
    })
  })

  describe('getTurbine', () => {
    it('fetches a single turbine by id', async () => {
      ;(api.get as any).mockResolvedValue({ data: mockTurbine })

      const result = await getTurbine('1')

      expect(api.get).toHaveBeenCalledWith('/turbines/1')
      expect(result).toEqual(mockTurbine)
    })
  })

  describe('createTurbine', () => {
    it('creates a new turbine', async () => {
      const payload: TurbinePayload = {
        name: 'WT-002',
        manufacturer: 'GE',
        mwRating: 15,
        lat: 52.5,
        lng: 13.4,
      }

      ;(api.post as any).mockResolvedValue({ data: { ...mockTurbine, ...payload } })

      const result = await createTurbine(payload)

      expect(api.post).toHaveBeenCalledWith('/turbines', payload)
      expect(result).toEqual(expect.objectContaining(payload))
    })

    it('creates turbine with minimal data', async () => {
      const payload: TurbinePayload = { name: 'WT-003' }

      ;(api.post as any).mockResolvedValue({ data: { ...mockTurbine, ...payload } })

      const result = await createTurbine(payload)

      expect(api.post).toHaveBeenCalledWith('/turbines', payload)
      expect(result.name).toBe('WT-003')
    })
  })

  describe('updateTurbine', () => {
    it('updates a turbine', async () => {
      const updates: Partial<TurbinePayload> = {
        mwRating: 18,
      }

      const updatedTurbine = { ...mockTurbine, ...updates }
      ;(api.put as any).mockResolvedValue({ data: updatedTurbine })

      const result = await updateTurbine('1', updates)

      expect(api.put).toHaveBeenCalledWith('/turbines/1', updates)
      expect(result.mwRating).toBe(18)
    })

    it('updates multiple turbine fields', async () => {
      const updates: Partial<TurbinePayload> = {
        name: 'WT-Updated',
        mwRating: 20,
      }

      const updatedTurbine = { ...mockTurbine, ...updates }
      ;(api.put as any).mockResolvedValue({ data: updatedTurbine })

      const result = await updateTurbine('1', updates)

      expect(api.put).toHaveBeenCalledWith('/turbines/1', updates)
      expect(result.name).toBe('WT-Updated')
      expect(result.mwRating).toBe(20)
    })
  })

  describe('deleteTurbine', () => {
    it('deletes a turbine', async () => {
      ;(api.delete as any).mockResolvedValue({})

      await deleteTurbine('1')

      expect(api.delete).toHaveBeenCalledWith('/turbines/1')
    })
  })
})
