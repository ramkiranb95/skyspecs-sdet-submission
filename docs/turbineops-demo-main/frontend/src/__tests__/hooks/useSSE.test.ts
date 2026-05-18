import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useSSE } from '../../hooks/useSSE'
import type { SSEPlanEvent } from '../../types'

describe('useSSE', () => {
  let eventSourceMock: any

  beforeEach(() => {
    eventSourceMock = {
      addEventListener: vi.fn(),
      close: vi.fn(),
    }

    global.EventSource = vi.fn(() => eventSourceMock) as any
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('creates an EventSource connection to /api/events', () => {
    const callback = vi.fn()
    renderHook(() => useSSE(callback))

    expect(global.EventSource).toHaveBeenCalledWith('/api/events')
  })

  it('listens for plan_generated events', () => {
    const callback = vi.fn()
    renderHook(() => useSSE(callback))

    expect(eventSourceMock.addEventListener).toHaveBeenCalledWith(
      'plan_generated',
      expect.any(Function),
    )
  })

  it('calls callback with parsed event data', () => {
    const callback = vi.fn()
    renderHook(() => useSSE(callback))

    const eventHandler = eventSourceMock.addEventListener.mock.calls[0][1]
    const mockEvent = {
      data: JSON.stringify({
        inspectionId: 'test-123',
        priority: 'HIGH',
        total: 5000,
        at: '2026-05-11T10:00:00Z',
      } as SSEPlanEvent),
    }

    eventHandler(mockEvent)

    expect(callback).toHaveBeenCalledWith({
      inspectionId: 'test-123',
      priority: 'HIGH',
      total: 5000,
      at: '2026-05-11T10:00:00Z',
    })
  })

  it('ignores malformed event data', () => {
    const callback = vi.fn()
    renderHook(() => useSSE(callback))

    const eventHandler = eventSourceMock.addEventListener.mock.calls[0][1]
    const malformedEvent = {
      data: 'invalid json',
    }

    eventHandler(malformedEvent)

    expect(callback).not.toHaveBeenCalled()
  })

  it('closes EventSource on unmount', () => {
    const callback = vi.fn()
    const { unmount } = renderHook(() => useSSE(callback))

    unmount()

    expect(eventSourceMock.close).toHaveBeenCalled()
  })

  it('updates callback on dependency change', () => {
    const callback1 = vi.fn()
    const callback2 = vi.fn()

    const { rerender } = renderHook(
      ({ callback }: { callback: (event: SSEPlanEvent) => void }) => useSSE(callback),
      { initialProps: { callback: callback1 } },
    )

    const eventHandler = eventSourceMock.addEventListener.mock.calls[0][1]
    const mockEvent = {
      data: JSON.stringify({
        inspectionId: 'test-123',
        priority: 'MEDIUM',
        total: 3000,
        at: '2026-05-11T10:00:00Z',
      } as SSEPlanEvent),
    }

    rerender({ callback: callback2 })
    eventHandler(mockEvent)

    expect(callback2).toHaveBeenCalledWith(
      expect.objectContaining({
        inspectionId: 'test-123',
      }),
    )
  })
})
