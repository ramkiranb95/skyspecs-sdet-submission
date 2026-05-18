// @ts-check
'use strict';

const { test: base, request } = require('@playwright/test');
const { CREDENTIALS, API_URL } = require('../utils/constants.js');
const path = require('path');
const fs   = require('fs');

/**
 * Generates a storageState file for a given role by calling POST /api/auth/login
 * and writing the token into localStorage format that Playwright understands.
 *
 * Run once before the suite:
 *   node fixtures/auth.fixture.js
 *
 * Or called automatically from globalSetup (if configured).
 */
async function generateStorageState(role) {
  const apiRequest = await request.newContext({ baseURL: API_URL });
  const creds = CREDENTIALS[role];

  const response = await apiRequest.post('/api/auth/login', {
    data: { email: creds.email, password: creds.password },
  });

  if (!response.ok()) {
    throw new Error(`Auth setup failed for role "${role}": ${response.status()}`);
  }

  const { access_token, user } = await response.json();

  // Playwright storageState format — localStorage entry per origin
  // Keys confirmed from AuthContext.tsx: 'token' and 'user' (JSON stringified)
  const storageState = {
    cookies: [],
    origins: [
      {
        origin: 'http://localhost:3000',
        localStorage: [
          { name: 'token', value: access_token },
          { name: 'user',  value: JSON.stringify(user) },
        ],
      },
    ],
  };

  const authDir  = path.resolve(__dirname, '../auth');
  const filePath = path.join(authDir, `${role}.json`);

  if (!fs.existsSync(authDir)) fs.mkdirSync(authDir, { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(storageState, null, 2));

  await apiRequest.dispose();
  return filePath;
}

/**
 * Generate storageState files for all three roles.
 * Called from npm run auth:setup or directly.
 */
async function setupAllRoles() {
  for (const role of ['admin', 'engineer', 'viewer']) {
    const file = await generateStorageState(role);
    console.log(`Auth state saved: ${file}`);
  }
}

// Allow direct execution: node fixtures/auth.fixture.js
if (require.main === module) {
  setupAllRoles().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { generateStorageState, setupAllRoles };
