// @ts-check
'use strict';

/**
 * Findings API client.
 * All functions receive an authenticated APIRequestContext.
 */

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} inspectionId
 * @param {object} data
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function createFinding(request, inspectionId, data) {
  return request.post(`/api/inspections/${inspectionId}/findings`, { data });
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} id
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function getFinding(request, id) {
  return request.get(`/api/findings/${id}`);
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} inspectionId
 * @param {object} [params]
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function listFindings(request, inspectionId, params) {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  return request.get(`/api/inspections/${inspectionId}/findings${qs}`);
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} id
 * @param {object} data
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function updateFinding(request, id, data) {
  return request.put(`/api/findings/${id}`, { data });
}

/**
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} id
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function deleteFinding(request, id) {
  return request.delete(`/api/findings/${id}`);
}

module.exports = { createFinding, getFinding, listFindings, updateFinding, deleteFinding };
