// @ts-check
'use strict';

const BASE_URL = 'http://localhost:3000';
const API_URL  = 'http://localhost:4000';
const GQL_URL  = `${API_URL}/graphql`;

const CREDENTIALS = {
  admin:    { email: 'admin@example.com',   password: 'admin123' },
  engineer: { email: 'eng@example.com',     password: 'engineer123' },
  viewer:   { email: 'viewer@example.com',  password: 'viewer123' },
};

// Timeout constants — always import from here, never hardcode inline
const SHORT_WAIT = 2_000;  // negative assertions (not.toBeVisible) — intentionally tight
const WAIT       = 5_000;  // all other waits: navigation, API-backed UI, SSE events, toasts

// Finding categories (mirror Prisma enum)
const CATEGORY = {
  BLADE_DAMAGE: 'BLADE_DAMAGE',
  LIGHTNING:    'LIGHTNING',
  EROSION:      'EROSION',
  UNKNOWN:      'UNKNOWN',
};

// Repair plan priorities
const PRIORITY = {
  HIGH:   'HIGH',
  MEDIUM: 'MEDIUM',
  LOW:    'LOW',
};

// Inspection data sources (mirror Prisma enum)
const DATA_SOURCE = {
  DRONE:  'DRONE',
  MANUAL: 'MANUAL',
};

// User roles
const ROLE = {
  ADMIN:    'ADMIN',
  ENGINEER: 'ENGINEER',
  VIEWER:   'VIEWER',
};

// Frontend routes
const ROUTES = {
  LOGIN:        '/login',
  TURBINES:     '/turbines',
  INSPECTIONS:  '/inspections',
  REPAIR_PLANS: '/repair-plans',
  ADMIN:        '/admin',
};

module.exports = {
  BASE_URL,
  API_URL,
  GQL_URL,
  CREDENTIALS,
  SHORT_WAIT,
  WAIT,
  CATEGORY,
  DATA_SOURCE,
  PRIORITY,
  ROLE,
  ROUTES,
};
