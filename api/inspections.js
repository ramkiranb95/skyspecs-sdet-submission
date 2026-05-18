// @ts-check
'use strict';

/**
 * Inspections API client.
 * All functions receive an authenticated APIRequestContext.
 */

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {object} data
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function createInspection(request, data) {
  return request.post('/api/inspections', { data });
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} id
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function getInspection(request, id) {
  return request.get(`/api/inspections/${id}`);
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {object} [params]
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function listInspections(request, params) {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  return request.get(`/api/inspections${qs}`);
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} id
 * @param {object} data
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function updateInspection(request, id, data) {
  return request.put(`/api/inspections/${id}`, { data });
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} id
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function deleteInspection(request, id) {
  return request.delete(`/api/inspections/${id}`);
}

module.exports = {
  createInspection,
  getInspection,
  listInspections,
  updateInspection,
  deleteInspection,
};
