import { useEffect, useRef } from 'react'
import type { SSEPlanEvent } from '../types'

export function useSSE(onPlanGenerated: (event: SSEPlanEvent) => void) {
  const cbRef = useRef(onPlanGenerated)
  cbRef.current = onPlanGenerated

  useEffect(() => {
    const es = new EventSource('/api/events')
    es.addEventListener('plan_generated', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as SSEPlanEvent
        cbRef.current(data)
      } catch {
        // ignore malformed events
      }
    })
    return () => es.close()
  }, [])
}
