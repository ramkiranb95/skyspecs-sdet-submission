// @ts-check
'use strict';

/**
 * Repair Plans API client.
 * All functions receive an authenticated APIRequestContext.
 */

/**
 * Generate (or regenerate) a repair plan for the given inspection.
 * Upserts — safe to call multiple times on the same inspectionId.
 *
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} inspectionId
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function generatePlan(request, inspectionId) {
  return request.post(`/api/repair-plans/${inspectionId}/generate`);
}

/**
 * Get the repair plan for a given inspectionId.
 *
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} inspectionId
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function getPlan(request, inspectionId) {
  return request.get(`/api/repair-plans/${inspectionId}`);
}

/**
 * List all repair plans.
 *
 * @param {import('@playwright/test').APIRequestContext} request
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function listPlans(request) {
  return request.get('/api/repair-plans');
}

module.exports = { generatePlan, getPlan, listPlans };
