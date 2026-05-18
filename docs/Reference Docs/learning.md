---
name: learning
description: Lessons learned from building and running the TurbineOps Lite test suite — things to check before writing assertions, common traps, and how to reason about test vs app bugs.
type: reference
---

# Learning Log — TurbineOps Lite Test Suite

## 1. Read the framework before writing status code assertions

**What happened:** AUTH-API-001/002/003 failed because tests asserted `200` on login. The app returned `201`.

**Root cause:** NestJS defaults all `@Post()` handlers to HTTP `201` unless `@HttpCode(HttpStatus.OK)` is explicitly added. This is a framework default — not REST standard behaviour. REST says `200 OK` for a login (authentication, not resource creation).

**Lesson:**
- Before writing any status code assertion, check the controller decorator: does it have `@HttpCode()`?
- If it does not, NestJS POST → 201, GET → 200, PUT → 200, DELETE → 200 by default.
- `201` on login is a **bug** (API standards violation) — the test assertion `toBe(200)` is correct. Do not change the test to match the bug.
- General rule: **read the controller source before assuming HTTP codes**.

---

## 2. Never use ESM dynamic import inside CommonJS spec files

**What happened:** TOKEN-003 used `import('jose')` inside a `// @ts-check` `'use strict'` CommonJS file. It crashed at test start.

**Root cause:** Playwright test files in this project use CommonJS (`require()`). ESM dynamic `import()` is not guaranteed to work in CommonJS context with Node.js CJS module resolution.

**Lesson:**
- If a test needs to craft a JWT, do it by hand: `Buffer.from(JSON.stringify(header)).toString('base64url')`.
- No external JWT libraries needed for negative security tests.
- Never add ESM `import()` calls to `.js` files that start with `'use strict'` and use `require()` — they are CJS modules.

---

## 3. Test goal is to find bugs — not to make tests pass

**What happened:** Temptation arose to change `toBe(200)` to `toBe(201)` or `toBe(0)` to `toBe(1)` to make failures go away.

**Principle:**
- A failing test that catches a real bug is **more valuable than a passing test**.
- Only change a test assertion if the test logic itself is wrong (wrong field name, wrong setup, flaky date, broken import).
- If the app behaviour is wrong and the assertion correctly describes expected behaviour — **leave the test failing**. The red signal is the deliverable.
- Document what the test catches in a `// BUG-XXX:` comment so the intent is clear.

---

## 4. Cascade delete must be explicit in Prisma — it is not automatic

**What happened:** Deleting an inspection did not delete its findings. Deleting a turbine did not delete its inspections. Tests LIFECYCLE-002 and DB-004 failed.

**Root cause:** Prisma requires `onDelete: Cascade` on every relation that should cascade. Without it, the database enforces referential integrity — delete of a parent either fails (FK violation) or orphans the children depending on the DB default.

**Schema pattern to check:**
```prisma
model Finding {
  inspection   Inspection @relation(fields: [inspectionId], references: [id], onDelete: Cascade)
  inspectionId String
}
```

**Lesson:**
- Always check `schema.prisma` for `onDelete` on every FK relation.
- Absence of `onDelete: Cascade` = no cascade = data integrity risk.
- Test cascade behaviour explicitly in lifecycle tests: create parent → create child → delete parent → assert child is gone.

---

## 5. Check-then-act duplicate checks are not race-condition safe

**What happened:** TC-037 showed that 2 out of 5 concurrent inspection POSTs with the same `turbineId+date` both returned `201` instead of exactly 1 succeeding.

**Root cause:** `InspectionsService.create()` does `findFirst` then `create` — two separate DB round-trips. Under concurrency, both requests pass the `findFirst` check before either commits the `create`. No `@@unique` constraint on `[turbineId, date]` in the Prisma schema to act as a DB-level safety net.

**Lesson:**
- Application-level duplicate checks (`findFirst` + `create`) are **never race-condition safe**.
- The correct fix is a `@@unique` constraint in the schema — the DB enforces uniqueness atomically.
- Catch the resulting `P2002` Prisma error and convert it to `ConflictException`.
- Always test concurrent duplicate submission — it reveals gaps that sequential tests miss.

---

## 6. SSE endpoints need special handling in tests

**What happened:**
- TC-030: `request.get()` on the SSE endpoint hung for 30 seconds — Playwright's APIRequestContext keeps the stream open indefinitely.
- TC-029: `toHaveProperty('totalEstimatedCost')` failed because the actual payload field is `total`.

**Lessons:**
- **Never use `request.get()` for SSE streams** — the connection stays open. Use Node's `http.request` with an explicit abort/timeout, as done in `captureSSEEvent()`.
- **Always read the service source to get the exact SSE payload shape** before writing assertions. `broadcastPlanGenerated()` in `repair-plans.service.ts` uses `total`, not `totalEstimatedCost`.
- **Register the SSE listener before triggering the event** — if `generate` fires before the listener connects, the event is missed entirely.

---

## 7. Flaky test — random date offsets cause 409 collisions in loop tests

**What happened:** TC-111 runs 4 sub-iterations, each creating an inspection with a random offset of 0–300 days. Two iterations picked the same date → second `setupInspection` call returned `409` → test failed unpredictably.

**Lesson:**
- Never use `Math.random()` to generate dates inside loops where uniqueness is required.
- Use a deterministic, index-based offset: `Date.now() - (index * 86_400_000)` gives each iteration a unique day.
- Flakiness from random data is a test bug — it masks real behaviour and gives false confidence when it passes.

---

## 8. Cleanup strategy — inline delete vs afterEach

**Current state of the suite:**
- `findings.api.spec.js`, `repairPlans.api.spec.js` — use `beforeEach`/`afterEach` with ID arrays. **Cleanup is guaranteed** even on test failure.
- `turbines.api.spec.js`, `inspections.api.spec.js` — inline `await adminRequest.delete(...)` at the end of each test. **Cleanup is skipped if the test fails mid-way** — data leaks into DB.
- `auth.api.spec.js` — creates no persistent data. No cleanup needed.

**Lesson:**
- For any test that creates a persistent entity, always use `afterEach` for cleanup.
- Inline cleanup only works if the test always reaches that line — it does not on assertion failure.
- Accumulated test data causes false 409 failures on repeated runs and inflates DB size.

**Pattern to follow:**
```js
test.beforeEach(async ({ adminRequest }) => {
  createdIds = [];
  // create setup entities
});

test.afterEach(async ({ adminRequest }) => {
  for (const id of createdIds) {
    await adminRequest.delete(`/api/resource/${id}`);
  }
});
```

---

## 9. Mass assignment — know the ValidationPipe configuration before asserting 201

**What happened:** TC-040 and TRB-014 asserted `201` expecting extra fields to be silently stripped. App returned `400` because `forbidNonWhitelisted: true` is set.

**Lesson:**
- Check `main.ts` for `ValidationPipe` config: `whitelist: true` strips, `forbidNonWhitelisted: true` rejects.
- Both protect against mass assignment — but the API behaviour differs.
- The correct assertion depends on which mode the app uses. Don't assume "strip" without reading the config.
- This difference is worth documenting in the API spec — clients need to know unknown fields are rejected.

---

## 10. Security gaps found by test suite — not just functional bugs

Tests caught two security issues that would not appear in happy-path functional testing:

| Bug | What the test checked | How |
|-----|----------------------|-----|
| BUG-004 | SSE endpoint open to unauthenticated clients | TC-030: GET /api/events with no token → expected 401, got 200 |
| BUG-017 | X-Powered-By: Express header exposed | TC-043: checked response headers for absence of fingerprinting header |

**Lesson:**
- Include header assertions in every API test that exercises an endpoint: check for `x-powered-by` absence, `content-type` presence, `cache-control` on SSE.
- Test unauthenticated access to every endpoint — including ones that "feel" public like SSE streams.
- A test that stays red because of a security bug is correct behaviour — do not suppress it.

---

## 11. Future dates in inspection dates — business logic gap to always check

**What happened:** During TC-111 loop analysis, date generation logic raised the question of whether future dates should be accepted.

**Finding:** `POST /api/inspections` with `date: "2099-01-01"` → `201`. No validation prevents future dates.

**Lesson:**
- Date fields that represent past events (inspections, audits, incidents) must always be validated with `@MaxDate(new Date())`.
- Date fields that represent future events (deadlines, maintenance windows) must always be validated with `@MinDate(new Date())`.
- Always ask: "does this date represent something that has happened or something that will happen?"

---

## 12. Use expect.soft() for known app bugs that should not block the test from continuing

**What happened:** A status code assertion (`toBe(200)`) on a generate/regenerate call fails due to BUG-015 (app returns 201). This caused the entire TC-115 lifecycle test to stop at Step 1, never reaching the priority escalation or reset assertions — which are the actual business logic being verified.

**Lesson:**
- Use `expect.soft()` for assertions that document a **known app bug** when the rest of the test is still valuable even if that one assertion fails.
- `expect.soft()` records the failure but does not stop test execution — all remaining assertions still run.
- The test is reported as failed (correct — the bug is real), but all business logic assertions are still evaluated.
- Use standard `expect()` for all assertions that gate the test logic — if the response body is missing, there is nothing left to assert.

```js
// ✅ Soft assertion for known status code bug — test continues
expect.soft(res.status()).toBe(200);   // BUG-015: app returns 201
const body = await res.json();         // still runs
expect(body.priority).toBe('HIGH');    // still runs

// ❌ Hard assertion stops everything after this line if it fails
expect(res.status()).toBe(200);
const body = await res.json();         // never reached if status fails
```

---

## 13. Correct deletion order is mandatory — out-of-order delete causes 500, not a descriptive error

**What happened:** Tests that deleted a turbine before its inspections, or an inspection before its findings, received HTTP 500 with a raw Prisma FK constraint error. The test teardown was also silently failing, leaving orphaned records in the database that caused 409 conflicts on subsequent runs.

**Root cause:** The Prisma schema has no `onDelete: Cascade` on any relation. Deleting a parent before its children hits a FK constraint at the DB level. The service layer does not catch this — it propagates as 500.

**Correct deletion order (always):**
1. DELETE findings (by ID, one by one)
2. DELETE inspection (only after all findings removed)
3. DELETE turbine (only after all inspections removed)

**Lesson:**
- `afterEach` must always follow FK order: findings → inspections → turbines.
- Never delete a parent resource while children exist — even in teardown.
- The fact that the app returns 500 with no descriptive message for out-of-order delete is itself a bug (BUG-022) — but that does not change the correct teardown pattern in tests.
- Track all created entity IDs in arrays per test scope: `findingIds`, `inspectionIds`, `turbineIds` — and clean them all in `afterEach` in the correct order.
