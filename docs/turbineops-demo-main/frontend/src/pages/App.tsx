import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '../context/AuthContext'
import { ProtectedRoute } from '../routes/ProtectedRoute'
import { PublicRoute } from '../routes/PublicRoute'
import { AdminRoute } from '../routes/AdminRoute'
import { LoginPage } from './LoginPage'
import { TurbinesPage } from './TurbinesPage'
import { TurbineDetailPage } from './TurbineDetailPage'
import { InspectionsPage } from './InspectionsPage'
import { InspectionDetailPage } from './InspectionDetailPage'
import { RepairPlansPage } from './RepairPlansPage'
import { AdminPage } from './AdminPage'

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public — redirect to /turbines if already logged in */}
          <Route element={<PublicRoute />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>

          {/* Protected — redirect to /login if not authenticated */}
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Navigate to="/turbines" replace />} />
            <Route path="/turbines" element={<TurbinesPage />} />
            <Route path="/turbines/:id" element={<TurbineDetailPage />} />
            <Route path="/inspections" element={<InspectionsPage />} />
            <Route path="/inspections/:id" element={<InspectionDetailPage />} />
            <Route path="/repair-plans" element={<RepairPlansPage />} />

            {/* Admin only — redirect to /turbines if not ADMIN */}
            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<AdminPage />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
