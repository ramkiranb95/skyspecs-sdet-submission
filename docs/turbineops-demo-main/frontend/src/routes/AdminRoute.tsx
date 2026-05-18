import React from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function AdminRoute() {
  const { role } = useAuth()
  return role === 'ADMIN' ? <Outlet /> : <Navigate to="/turbines" replace />
}
