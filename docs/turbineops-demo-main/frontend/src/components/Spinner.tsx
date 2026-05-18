import React from 'react'

export function Spinner() {
  return (
    <div className="flex justify-center items-center py-12">
      <div className="h-8 w-8 rounded-full border-4 border-brand-500 border-t-transparent animate-spin" />
    </div>
  )
}
