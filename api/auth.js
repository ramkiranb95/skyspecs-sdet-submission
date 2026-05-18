// @ts-check
'use strict';

const { API_URL } = require('../utils/constants.js');

/**
 * Login with email and password. Returns the full response body { access_token, user }.
 * Callers should assert res.status() before calling this if they need to test error paths.
 *
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string} email
 * @param {string} password
 * @returns {Promise<import('@playwright/test').APIResponse>}
 */
async function login(request, email, password) {
  return request.post(`${API_URL}/api/auth/login`, {
    data: { email, password },
  });
}

module.exports = { login };
