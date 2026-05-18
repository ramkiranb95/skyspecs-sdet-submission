import React, { ReactNode } from 'react'
import { Navbar } from './Navbar'

interface Props {
  children: ReactNode
  title?: string
  actions?: ReactNode
}

export function PageLayout({ children, title, actions }: Props) {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {(title || actions) && (
          <div className="flex items-center justify-between mb-6">
            {title && <h1 className="text-xl font-bold text-gray-900">{title}</h1>}
            {actions && <div className="flex gap-2">{actions}</div>}
          </div>
        )}
        {children}
      </main>
    </div>
  )
}
