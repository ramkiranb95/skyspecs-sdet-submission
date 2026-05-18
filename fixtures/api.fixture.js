// @ts-check
'use strict';

const { test: base } = require('@playwright/test');
const { loginAndGetToken } = require('../utils/api-helpers.js');

/** @typedef {import('@playwright/test').APIRequestContext} APIRequestContext */

/**
 * @typedef {Object} ApiFixtures
 * @property {APIRequestContext} adminRequest    - Authenticated as ADMIN
 * @property {APIRequestContext} engineerRequest - Authenticated as ENGINEER
 * @property {APIRequestContext} viewerRequest   - Authenticated as VIEWER
 * @property {string} adminToken
 * @property {string} engineerToken
 * @property {string} viewerToken
 */

/**
 * Wraps a base APIRequestContext injecting an Authorization header on every call.
 * @param {APIRequestContext} request
 * @param {string} token
 * @returns {APIRequestContext}
 */
function withAuth(request, token) {
  /** @type {Record<string, string>} */
  const authHeaders = { Authorization: `Bearer ${token}` };

  /**
   * Merges auth headers into caller-supplied options.
   * @param {Record<string, any>} [opts]
   * @returns {Record<string, any>}
   */
  function merge(opts) {
    const o = opts || {};
    return { ...o, headers: { ...authHeaders, ...(o['headers'] || {}) } };
  }

  /** @type {any} */
  const ctx = {
    get:     (/** @type {string} */ url, /** @type {Record<string,any>} */ opts) => request.get(url, merge(opts)),
    post:    (/** @type {string} */ url, /** @type {Record<string,any>} */ opts) => request.post(url, merge(opts)),
    put:     (/** @type {string} */ url, /** @type {Record<string,any>} */ opts) => request.put(url, merge(opts)),
    patch:   (/** @type {string} */ url, /** @type {Record<string,any>} */ opts) => request.patch(url, merge(opts)),
    delete:  (/** @type {string} */ url, /** @type {Record<string,any>} */ opts) => request.delete(url, merge(opts)),
    fetch:   (/** @type {string} */ url, /** @type {Record<string,any>} */ opts) => request.fetch(url, merge(opts)),
    dispose: () => request.dispose(),
  };
  return /** @type {APIRequestContext} */ (ctx);
}

/**
 * Extended test with role-scoped authenticated API contexts.
 * Import in all API spec files — never import directly from @playwright/test.
 * @type {import('@playwright/test').TestType<
 *   import('@playwright/test').PlaywrightTestArgs &
 *   import('@playwright/test').PlaywrightTestOptions &
 *   ApiFixtures,
 *   import('@playwright/test').PlaywrightWorkerArgs &
 *   import('@playwright/test').PlaywrightWorkerOptions
 * >}
 */
// @ts-ignore — base.extend runtime fixture types are narrowed via the @type annotation above
const test = base.extend({
  adminRequest: async ({ request }, use) => {
    const token = await loginAndGetToken(request, 'admin');
    await use(withAuth(request, token));
  },

  engineerRequest: async ({ request }, use) => {
    const token = await loginAndGetToken(request, 'engineer');
    await use(withAuth(request, token));
  },

  viewerRequest: async ({ request }, use) => {
    const token = await loginAndGetToken(request, 'viewer');
    await use(withAuth(request, token));
  },

  adminToken: async ({ request }, use) => {
    const token = await loginAndGetToken(request, 'admin');
    await use(token);
  },

  engineerToken: async ({ request }, use) => {
    const token = await loginAndGetToken(request, 'engineer');
    await use(token);
  },

  viewerToken: async ({ request }, use) => {
    const token = await loginAndGetToken(request, 'viewer');
    await use(token);
  },
});

const { expect } = base;

module.exports = { test, expect };
