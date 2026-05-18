// @ts-check
'use strict';

/**
 * RBAC matrix for TurbineOps API.
 * Sourced from PROJECT_CONTEXT.md section 6 and backend ROLES guards.
 *
 * canWrite = ADMIN | ENGINEER
 * canDelete = ADMIN only
 *
 * For DELETE paths that need a real ID, we use a sentinel that does not exist in DB.
 * VIEWER and ENGINEER should get 403 (RBAC check) before the server reaches 404.
 */

const RBAC_MATRIX = [
  // --- Turbines ---
  { role: 'admin',    method: 'GET',    path: '/api/turbines',                  expectedStatus: 200 },
  { role: 'engineer', method: 'GET',    path: '/api/turbines',                  expectedStatus: 200 },
  { role: 'viewer',   method: 'GET',    path: '/api/turbines',                  expectedStatus: 200 },

  { role: 'admin',    method: 'POST',   path: '/api/turbines',                  expectedStatus: 201 },
  { role: 'engineer', method: 'POST',   path: '/api/turbines',                  expectedStatus: 201 },
  { role: 'viewer',   method: 'POST',   path: '/api/turbines',                  expectedStatus: 403 },

  { role: 'admin',    method: 'DELETE', path: '/api/turbines/nonexistent-rbac-id', expectedStatus: 404 },
  { role: 'engineer', method: 'DELETE', path: '/api/turbines/nonexistent-rbac-id', expectedStatus: 403 },
  { role: 'viewer',   method: 'DELETE', path: '/api/turbines/nonexistent-rbac-id', expectedStatus: 403 },

  // --- Inspections ---
  { role: 'admin',    method: 'GET',    path: '/api/inspections',                  expectedStatus: 200 },
  { role: 'engineer', method: 'GET',    path: '/api/inspections',                  expectedStatus: 200 },
  { role: 'viewer',   method: 'GET',    path: '/api/inspections',                  expectedStatus: 200 },

  { role: 'admin',    method: 'POST',   path: '/api/inspections',                  expectedStatus: 400 }, // missing fields → 400 (passes auth/rbac)
  { role: 'engineer', method: 'POST',   path: '/api/inspections',                  expectedStatus: 400 },
  { role: 'viewer',   method: 'POST',   path: '/api/inspections',                  expectedStatus: 403 },

  { role: 'admin',    method: 'DELETE', path: '/api/inspections/nonexistent-rbac-id', expectedStatus: 404 },
  { role: 'engineer', method: 'DELETE', path: '/api/inspections/nonexistent-rbac-id', expectedStatus: 403 },
  { role: 'viewer',   method: 'DELETE', path: '/api/inspections/nonexistent-rbac-id', expectedStatus: 403 },

  // --- Findings ---
  { role: 'admin',    method: 'DELETE', path: '/api/findings/nonexistent-rbac-id', expectedStatus: 404 },
  { role: 'engineer', method: 'DELETE', path: '/api/findings/nonexistent-rbac-id', expectedStatus: 403 },
  { role: 'viewer',   method: 'DELETE', path: '/api/findings/nonexistent-rbac-id', expectedStatus: 403 },

  // --- Repair Plans ---
  { role: 'admin',    method: 'GET',    path: '/api/repair-plans',                           expectedStatus: 200 },
  { role: 'engineer', method: 'GET',    path: '/api/repair-plans',                           expectedStatus: 200 },
  { role: 'viewer',   method: 'GET',    path: '/api/repair-plans',                           expectedStatus: 200 },

  { role: 'admin',    method: 'POST',   path: '/api/repair-plans/nonexistent-rbac-id/generate', expectedStatus: 404 },
  { role: 'engineer', method: 'POST',   path: '/api/repair-plans/nonexistent-rbac-id/generate', expectedStatus: 404 },
  { role: 'viewer',   method: 'POST',   path: '/api/repair-plans/nonexistent-rbac-id/generate', expectedStatus: 403 },
];

module.exports = { RBAC_MATRIX };
