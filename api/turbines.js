// @ts-check
'use strict';

/**
 * Turbines API client.
 * All functions receive an authenticated APIRequestContext (adminRequest / engineerRequest).
 * Base URL is set by the fixture to http://localhost:4000 — paths are relative.
 */

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {object} data
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function createTurbine(request, data) {
  return request.post('/api/turbines', { data });
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} id
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function getTurbine(request, id) {
  return request.get(`/api/turbines/${id}`);
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function listTurbines(request) {
  return request.get('/api/turbines');
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} id
 * @param {object} data
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function updateTurbine(request, id, data) {
  return request.put(`/api/turbines/${id}`, { data });
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} id
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function deleteTurbine(request, id) {
  return request.delete(`/api/turbines/${id}`);
}

module.exports = { createTurbine, getTurbine, listTurbines, updateTurbine, deleteTurbine };
