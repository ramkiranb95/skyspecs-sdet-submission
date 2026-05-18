import React, { useEffect } from 'react'

interface Props {
  message: string
  type?: 'success' | 'info' | 'error'
  onClose: () => void
}

const colors = {
  success: 'bg-green-600',
  info: 'bg-brand-600',
  error: 'bg-red-600',
}

export function Toast({ message, type = 'info', onClose }: Props) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000)
    return () => clearTimeout(t)
  }, [onClose])

  return (
    <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-lg px-4 py-3 text-white shadow-lg ${colors[type]}`}>
      <span className="text-sm">{message}</span>
      <button onClick={onClose} className="text-white/80 hover:text-white text-lg leading-none">&times;</button>
    </div>
  )
}
