// @ts-check
'use strict';

const { API_URL, CREDENTIALS } = require('./constants.js');

/**
 * Login and return the JWT access token for a given role.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {'admin'|'engineer'|'viewer'} role
 * @returns {Promise<string>} access_token
 */
async function loginAndGetToken(request, role) {
  const creds = CREDENTIALS[role];
  const response = await request.post(`${API_URL}/api/auth/login`, {
    data: { email: creds.email, password: creds.password },
  });
  if (!response.ok()) {
    throw new Error(`Login failed for role "${role}": ${response.status()} ${await response.text()}`);
  }
  const body = await response.json();
  return body.access_token;
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {object} data - turbine payload
 * @returns {Promise<object>} created turbine
 */
async function createTurbine(request, token, data) {
  const response = await request.post(`${API_URL}/api/turbines`, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  if (!response.ok()) {
    throw new Error(`createTurbine failed: ${response.status()} ${await response.text()}`);
  }
  return response.json();
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {string} turbineId
 */
async function deleteTurbine(request, token, turbineId) {
  await request.delete(`${API_URL}/api/turbines/${turbineId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {object} data - inspection payload
 * @returns {Promise<object>} created inspection
 */
async function createInspection(request, token, data) {
  const response = await request.post(`${API_URL}/api/inspections`, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  if (!response.ok()) {
    throw new Error(`createInspection failed: ${response.status()} ${await response.text()}`);
  }
  return response.json();
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {string} inspectionId
 */
async function deleteInspection(request, token, inspectionId) {
  await request.delete(`${API_URL}/api/inspections/${inspectionId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {string} inspectionId
 * @param {object} data - finding payload (without inspectionId field)
 * @returns {Promise<object>} created finding
 */
async function createFinding(request, token, inspectionId, data) {
  const response = await request.post(
    `${API_URL}/api/inspections/${inspectionId}/findings`,
    {
      headers: { Authorization: `Bearer ${token}` },
      data: { ...data, inspectionId },
    }
  );
  if (!response.ok()) {
    throw new Error(`createFinding failed: ${response.status()} ${await response.text()}`);
  }
  return response.json();
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {string} findingId
 */
async function deleteFinding(request, token, findingId) {
  await request.delete(`${API_URL}/api/findings/${findingId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

/**
 * Generate a repair plan for an inspection.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} token
 * @param {string} inspectionId
 * @returns {Promise<object>} repair plan
 */
async function generateRepairPlan(request, token, inspectionId) {
  const response = await request.post(
    `${API_URL}/api/repair-plans/${inspectionId}/generate`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!response.ok()) {
    throw new Error(`generateRepairPlan failed: ${response.status()} ${await response.text()}`);
  }
  return response.json();
}

/**
 * Build a standard auth header object.
 * @param {string} token
 * @returns {object}
 */
function authHeader(token) {
  return { Authorization: `Bearer ${token}` };
}

module.exports = {
  loginAndGetToken,
  createTurbine,
  deleteTurbine,
  createInspection,
  deleteInspection,
  createFinding,
  deleteFinding,
  generateRepairPlan,
  authHeader,
};
