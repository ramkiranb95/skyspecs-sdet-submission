# BUG_REPORT.md — TurbineOps Lite

## Executive Summary

| Priority | Count |
|---|---|
| **Critical** | 7 |
| **High** | 12 |
| **Low** | 7 |
| **Total** | **26** |

### Bugs by category

| Category | Bugs |
|---|---|
| Functional bugs | BUG-003, BUG-011, BUG-018, BUG-023 |
| Missing validations | BUG-006, BUG-007, BUG-014, BUG-018, BUG-024 |
| RBAC / Security flaws | BUG-004, BUG-010, BUG-014, BUG-017, BUG-025, BUG-026 |
| Data consistency | BUG-001, BUG-003, BUG-005, BUG-013 |
| Race conditions | BUG-016 |
| Realtime inconsistencies | BUG-021 |
| Performance concerns | BUG-009 |
| UX reliability | BUG-008, BUG-010, BUG-011, BUG-022 |

---

## Bug Classification

### Severity

| Severity | Meaning |
|---|---|
| Critical | Data loss, security breach, core business flow blocked |
| High | Feature broken, incorrect business outcome, data integrity risk |
| Medium | Incorrect behaviour, missing validation, UX misleading |
| Low | Cosmetic, minor inconsistency, quality of life gap |

### Priority

When a test fails, log the bug using **Critical**, **High**, or **Low** only (aligned with [`TEST_STRATEGY.md`](TEST_STRATEGY.md) §7):

| Priority | Definition | Maps from test case priority | Action |
|---|---|---|---|
| **Critical** | Production or release blocker — data loss, security breach, core flow unusable | Critical | Fix before release; blocks sign-off |
| **High** | Major feature broken; workaround difficult; material user impact | High | Fix in current sprint |
| **Low** | Minor defect, cosmetic, or low user impact | Low | Track; does not block release unless severity warrants escalation |

**Rule:** Severity describes harm; priority drives fix urgency. Security threats and data integrity risks escalate priority even when severity appears moderate.

**Severity override:** Non-obvious failures that harm user trust or data integrity may be raised to **High** or **Critical** priority regardless of test case priority.

On test failure, follow the triage SOP in [`TEST_STRATEGY.md`](TEST_STRATEGY.md) §8.

---

## BUG-001 — No cascade delete on Turbine → Inspections → Findings

| Field | Detail |
|---|---|
| **Severity** | High |
| **Priority** | Critical |
| **Area** | Data Integrity / Backend |
| **Detected by** | Code review — Prisma schema analysis |
| **Expected** | Cascade delete removes inspections + findings, or API returns 409 with actionable message |
| **Actual** | HTTP 500 — unhandled FK constraint violation; turbine not deleted |

**Description:**  
The Prisma schema defines no `onDelete` cascade rules on any relation. Deleting a `Turbine` via `DELETE /api/turbines/:id` calls `prisma.turbine.delete()` directly. If related `Inspection` records exist, Prisma will throw a foreign key constraint violation at the database level. The application does not handle this — the turbines service catches no such error and returns no meaningful message to the caller.

**Code evidence:**  
`backend/prisma/schema.prisma` — `Inspection` relation on `Turbine` has no `onDelete` clause.  
`backend/src/turbines/turbines.service.ts` line `remove()` — calls `prisma.turbine.delete()` with no pre-check or cascade handling.

**Reproduction steps:**  
1. Create a turbine  
2. Create an inspection for that turbine  
3. `DELETE /api/turbines/:id`  
4. Observe: HTTP 500 or unhandled Prisma error — turbine not deleted


**Impact:** Admin cannot delete turbines that have inspection history — core admin workflow blocked.

---

## BUG-002 — MongoDB audit log failure is silently swallowed

| Field | Detail |
|---|---|
| **Severity** | High |
| **Priority** | High |
| **Area** | Observability / Backend |
| **Detected by** | Code review — `mongo.service.ts` |
| **Expected** | MongoDB failure surfaced to caller, or dead-letter/retry mechanism in place |
| **Actual** | Audit log silently dropped; caller receives no error; compliance gap |

**Description:**  
`MongoService.log()` wraps the MongoDB insert in a try/catch that only logs a warning. If MongoDB is unavailable or the write fails, the calling service (InspectionsService, RepairPlansService) receives no error and continues normally. The audit trail is silently dropped with no indication to the caller or the end user.

**Code evidence:**  
`backend/src/mongo/mongo.service.ts`:
```typescript
async log(entry: InspectionLog): Promise<void> {
  if (!this.db) return;         // silently skips if mongo not connected
  try {
    await this.db.collection('inspection_logs').insertOne(entry);
  } catch (err) {
    this.logger.warn(`Mongo log failed: ${(err as Error).message}`); // swallowed
  }
}
```


---

## BUG-003 — Dual applySeverityRule implementations with different behaviour

| Field | Detail |
|---|---|
| **Severity** | High |
| **Priority** | Critical |
| **Area** | Business Logic / Backend |
| **Detected by** | Code review — cross-file analysis of `findings.service.ts` and `repair-plans.service.ts` |
| **Expected** | Single shared business rule; snapshot reflects actual stored severity |
| **Actual** | Repair plan snapshot may show different severity than the finding record in the database |

**Description:**  
The severity rule for BLADE_DAMAGE + "crack" is implemented in two places with **opposite behaviour**:

- `FindingsService.applySeverityRule()` — **throws** `BadRequestException` if severity < 4 (blocks creation)
- `RepairPlansService.applySeverityRule()` — **silently adjusts** severity upward to `Math.max(4, severity)` (mutates without error)

This means a finding with severity 2 + "crack" is rejected at creation time, but if it somehow exists in the DB, the repair plan generator silently upgrades its severity in the snapshot — without updating the actual finding record in PostgreSQL.

**Code evidence:**  
`findings.service.ts` line 13–19: throws `BadRequestException`  
`repair-plans.service.ts` line 25–29: returns `Math.max(4, severity)` silently


---

## BUG-004 — SSE `/api/events` endpoint has no authentication

| Field | Detail |
|---|---|
| **Severity** | High |
| **Priority** | Critical |
| **Area** | Security / OWASP A01 Broken Access Control |
| **Detected by** | Code review — `repair-plans.controller.ts` |
| **Expected** | HTTP 401 for any request without a valid JWT |
| **Actual** | HTTP 200 — stream opens for unauthenticated clients; repair plan data exposed |

**Description:**  
The `GET /api/events` SSE endpoint has no `@UseGuards(JwtAuthGuard)` decorator. Any unauthenticated client can connect and receive real-time repair plan events including `inspectionId`, `priority`, and `total cost` data.

**Code evidence:**  
`backend/src/repair-plans/repair-plans.controller.ts`:
```typescript
@Get('events')
sse(@Res() res: Response) {   // no @UseGuards, no @ApiBearerAuth
```
Compare with other endpoints which all have `@UseGuards(JwtAuthGuard, RolesGuard)`.

**Reproduction steps:**  
1. `curl http://localhost:4000/api/events` — no Authorization header  
2. Observe: stream opens; ping event received; plan_generated events arrive when any user generates a plan


---

## BUG-005 — No cascade delete on Inspection → Findings — DELETE returns 500

| Field | Detail |
|---|---|
| **Severity** | Critical |
| **Priority** | Critical |
| **Area** | Data Integrity / Backend |
| **Detected by** | Prisma schema analysis + automated test `inspections.api.spec.js` TC-015 |
| **Expected** | HTTP 200/204 — inspection and all child findings deleted |
| **Actual** | HTTP 500 — FK constraint violation; inspection not deleted; findings not deleted |

**Description:**  
`Finding` references `Inspection` via `inspectionId` with no `onDelete: Cascade` on the Prisma relation. When `DELETE /api/inspections/:id` is called for an inspection that has findings, `prisma.inspection.delete()` hits a PostgreSQL foreign key constraint violation. The service does not catch this error — it propagates as an unhandled Prisma error, returning HTTP **500** to the caller. The inspection is **not deleted**. The findings remain. This is worse than orphaning: the delete operation fails entirely.

**Code evidence:**  
`backend/prisma/schema.prisma` — `Finding` model:
```prisma
model Finding {
  inspection   Inspection @relation(fields: [inspectionId], references: [id])
  // no onDelete: Cascade
}
```
`backend/src/inspections/inspections.service.ts` — `remove()`:
```typescript
async remove(id: string) {
  return this.prisma.inspection.delete({ where: { id } }); // throws P2003 if findings exist
}
```

**Reproduction steps:**  
1. Create a turbine  
2. Create an inspection  
3. Add at least one finding to the inspection  
4. `DELETE /api/inspections/:id`  
5. Observe: HTTP **500** — inspection not deleted


**Fix:** Add `onDelete: Cascade` to the `Finding` → `Inspection` relation in `schema.prisma` and run a migration. Alternatively, explicitly delete findings before the inspection in `inspections.service.ts remove()`.

---

## BUG-006 — No `@Min(0)` on `estimatedCost` — negative costs accepted

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | Input Validation / Backend |
| **Detected by** | DTO code review — `create-finding.dto.ts` |
| **Expected** | HTTP 400 — negative cost rejected at validation layer |
| **Actual** | HTTP 201 — negative cost stored; repair plan total can become negative |

**Description:**  
`CreateFindingDto.estimatedCost` has `@IsNumber()` but no `@Min(0)` decorator. The API accepts negative cost values (e.g. `-1`, `-99999`), which are stored in PostgreSQL and included in `totalEstimatedCost` calculations for repair plans. This can result in negative total repair costs — a nonsensical business value.

**Code evidence:**  
`backend/src/findings/dto/create-finding.dto.ts`:
```typescript
@IsNumber()
@Field(() => Float)
estimatedCost!: number;   // no @Min(0)
```

**Reproduction:**  
`POST /api/inspections/:id/findings` with `{ estimatedCost: -1, ... }` → HTTP 201


---

## BUG-007 — No `@MaxLength` on turbine name or finding notes — unbounded input

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | Input Validation / Backend + Frontend |
| **Detected by** | Code review — DTO review + frontend source |
| **Expected** | `@MaxLength` enforced at API level (e.g. name ≤ 255, notes ≤ 5000) |
| **Actual** | Unbounded — 10,000+ character inputs accepted; UI layout can break |

**Description:**  
`CreateTurbineDto.name` has `@IsNotEmpty()` but no `@MaxLength`. `CreateFindingDto.notes` has `@IsOptional()` but no `@MaxLength`. The frontend has no `maxLength` HTML attribute on these fields either. Any string length is accepted and stored. A 1 MB turbine name or notes field will be persisted to PostgreSQL and returned in all list responses, degrading performance and potentially breaking UI layout.


---

## BUG-008 — Float precision overflow on large `estimatedCost` values

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | Data Display / Frontend |
| **Detected by** | Exploratory testing — visible in app screenshots |
| **Expected** | API rejects extreme values, or frontend caps/abbreviates display (e.g. `>$1B`) |
| **Actual** | Table cell overflows; number renders as nonsensical repeating zero string |

**Description:**  
`totalEstimatedCost` is stored as a PostgreSQL `Float` (double precision). When a finding has an extremely large `estimatedCost` (e.g. `39487598473598350000000000`), JavaScript's `toLocaleString()` on the frontend renders the value as a garbage string of repeating zeros: `$39,487,598,473,598,350,000,000,000,000,000,000,000...` This overflows the table cell on both the Repair Plans list page and the Inspection Detail plan card, breaking the table layout.

**Root cause chain:**  
1. No `@Min(0)` / `@Max` on estimatedCost DTO → any number accepted  
2. Prisma stores as Float → precision lost for very large values  
3. Frontend uses `toLocaleString()` with no upper bound guard → renders garbage


---

## BUG-009 — No pagination on list endpoints — unbounded response size

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | Low |
| **Area** | Performance / Backend |
| **Detected by** | Code review — all `findMany` calls have no `take`/`skip` |
| **Expected** | `?page=1&limit=50` query param support with paginated response |
| **Actual** | All records returned in a single response regardless of dataset size |

**Description:**  
`GET /api/turbines`, `GET /api/inspections`, `GET /api/inspections/:id/findings`, and `GET /api/repair-plans` all return the full dataset with no pagination. At scale (e.g. 10,000 turbines), these responses will be multi-MB JSON payloads causing slow page loads, high memory usage, and potential OOM on the backend.

**Code evidence:**  
`turbines.service.ts findAll()` — `prisma.turbine.findMany({ orderBy: ... })` — no `take`/`skip`


---

## BUG-010 — JWT has no refresh mechanism — 7-day expiry with no renewal

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | Low |
| **Area** | Security / Session Management |
| **Detected by** | Code review — auth service |
| **Expected** | Refresh token flow or sliding session with expiry warning |
| **Actual** | Hard expiry — user loses session without warning; no renewal path |

**Description:**  
JWT tokens are issued with a fixed expiry (typically 7 days based on NestJS JWT defaults). There is no refresh token endpoint. When a token expires, the user is silently redirected to `/login` with no explanation. For field engineers actively using the app, a mid-session expiry causes all unsaved work to be lost with no warning.


---

## BUG-011 — No edit/delete action on Turbine detail page — UI consistency gap

| Field | Detail |
|---|---|
| **Severity** | Low |
| **Priority** | Low |
| **Area** | UX / Frontend |
| **Detected by** | Exploratory testing + frontend source review |
| **Expected** | Edit button on turbine detail page, consistent with the list page |
| **Actual** | Detail page is read-only — edit only accessible from the list view |

**Description:**  
On `/turbines/:id` (turbine detail page), the UI shows the turbine info card (name, manufacturer, MW rating, lat, lng) with no Edit or Delete button. The only way to edit a turbine is to navigate back to `/turbines` and click Edit from the list row. This is inconsistent with standard CRUD UI patterns — a user on the detail page has no action path.

**Code evidence:**  
`frontend/src/pages/TurbineDetailPage.tsx` — renders info grid only, no edit/delete controls.  
`frontend/src/pages/TurbinesPage.tsx` — Edit and Delete buttons exist on list rows only.


---

## BUG-012 — Inspection date overlap check uses exact datetime match — timezone edge case

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | Business Logic / Backend |
| **Detected by** | Code review — `inspections.service.ts` |
| **Expected** | Date comparison normalised to calendar date (date-only, not datetime) |
| **Actual** | Exact datetime match — timezone-dependent; may miss duplicates or block valid inspections |

**Description:**  
The overlap detection for duplicate inspections compares `date: new Date(dto.date)` against the stored `DateTime`. If the client submits `2026-09-15` (date string), `new Date("2026-09-15")` is interpreted as UTC midnight. If the stored inspection was created with a local timezone offset, the match may fail even for the same calendar date — allowing a duplicate to slip through — or may block a legitimate same-day inspection in a different timezone.

**Code evidence:**  
`inspections.service.ts`:
```typescript
const overlap = await this.prisma.inspection.findFirst({
  where: { turbineId: dto.turbineId, date: new Date(dto.date) },
});
```


---

## BUG-013 — No Prisma + MongoDB transaction — inconsistent state if MongoDB write fails after Prisma commit

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | Data Consistency / Backend |
| **Detected by** | Code review — `inspections.service.ts` and `repair-plans.service.ts` flow analysis |
| **Expected** | Saga/outbox pattern for eventual consistency, or explicit best-effort acknowledgement |
| **Actual** | No transaction boundary — PostgreSQL commit + MongoDB failure = silent partial state |

**Description:**  
Both inspection create and repair plan generate first write to PostgreSQL via Prisma, then attempt to log to MongoDB. If the PostgreSQL commit succeeds but the MongoDB write fails (even silently per BUG-002), the audit log is incomplete. Conversely, there is no rollback of the Prisma transaction if the MongoDB write fails. The two stores are permanently out of sync with no reconciliation path.


---

## BUG-014 — `rawPackageUrl` accepts any string — no URL validation or SSRF protection

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | Security / OWASP A08 |
| **Detected by** | Code review — DTO review + frontend source |
| **Expected** | `@IsUrl()` on DTO; SSRF allowlist if URL is ever fetched server-side |
| **Actual** | Any string accepted — URL format not enforced; SSRF-exploitable if URL is fetched |

**Description:**  
The New Inspection modal uses `type="url"` for `rawPackageUrl` (browser-level validation only). The backend DTO has no `@IsUrl()` decorator. Any string can be submitted via direct API call. More critically, if any future backend feature fetches this URL (e.g. for data ingestion), it would be vulnerable to SSRF — an attacker could supply `http://169.254.169.254/latest/meta-data` (AWS metadata endpoint) and exfiltrate cloud credentials.

**Reproduction:**  
`POST /api/inspections` with `rawPackageUrl: "not-a-url"` → HTTP 201 — accepted without error  
`POST /api/inspections` with `rawPackageUrl: "http://169.254.169.254/latest/meta-data"` → HTTP 201 — stored


---

## BUG-015 — Non-standard HTTP status codes across multiple endpoints

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | Low |
| **Area** | API Standards / REST Compliance |
| **Detected by** | Automated tests — `auth.api.spec.js` AUTH-API-001/002/003; `turbines.api.spec.js` TRB-API-005 |
| **Expected** | `POST /api/auth/login` → 200; `DELETE` endpoints → 204 No Content |
| **Actual** | Login returns 201; deletes return 200 with body `true` |

**Description:**  
Multiple endpoints return HTTP status codes that violate REST conventions. The root cause is NestJS framework defaults — all `@Post()` handlers default to `201` and services returning primitive `true` are serialised as `200` — unless `@HttpCode()` is explicitly applied. No controller in the codebase overrides these defaults.

**Affected endpoints:**

| Endpoint | Actual | Expected | Reason |
|----------|--------|----------|--------|
| `POST /api/auth/login` | `201` | **200** | Authentication — not resource creation |
| `DELETE /api/turbines/:id` | `200` with body `true` | **204 No Content** | Successful delete has no response body |
| `DELETE /api/inspections/:id` | `200` with body `true` | **204 No Content** | Same |
| `DELETE /api/findings/:id` | `200` with body `true` | **204 No Content** | Same |

**Code evidence:**  
`auth.controller.ts` — `@Post('login')` has no `@HttpCode(HttpStatus.OK)`  
`turbines.service.ts`, `inspections.service.ts`, `findings.service.ts` — `remove()` returns `true`; controllers have no `@HttpCode(HttpStatus.NO_CONTENT)`

**Fix:**
- Add `@HttpCode(HttpStatus.OK)` to `auth.controller.ts login()`
- Add `@HttpCode(HttpStatus.NO_CONTENT)` to all `@Delete()` handlers; change `remove()` to return `void`

---

## BUG-016 — Concurrent duplicate inspection creation — race condition allows double entry

| Field | Detail |
|---|---|
| **Severity** | High |
| **Priority** | Critical |
| **Area** | Data Integrity / Business Logic |
| **Detected by** | Automated test — `performance.api.spec.js` TC-037 |
| **Expected** | Exactly 1 `201`; all remaining concurrent requests return `409 Conflict` |
| **Actual** | 2 or more `201` responses under concurrent load — duplicate inspections created |

**Description:**  
The duplicate inspection check in `InspectionsService.create()` uses a `findFirst` read followed by a `create` write — a classic check-then-act race condition. Under concurrent load, two requests for the same `turbineId + date` can both pass the `findFirst` check before either completes the `create`, resulting in two inspections for the same turbine on the same date. The Prisma schema has no `@@unique([turbineId, date])` constraint, so the database does not enforce uniqueness either.

**Code evidence:**  
`backend/src/inspections/inspections.service.ts`:
```typescript
const overlap = await this.prisma.inspection.findFirst({  // read
  where: { turbineId: dto.turbineId, date: new Date(dto.date) },
});
if (overlap) throw new ConflictException(...);
const inspection = await this.prisma.inspection.create({ ... });  // write
// — no atomic lock between read and write
```
`backend/prisma/schema.prisma` — `Inspection` model has no `@@unique([turbineId, date])`.

**Reproduction:**  
Send 5 concurrent `POST /api/inspections` requests with identical `turbineId + date`. More than 1 returns `201`.


**Fix:** Add `@@unique([turbineId, date])` to the Prisma schema and handle the resulting `P2002` unique constraint violation as a `ConflictException`.

---

## BUG-017 — X-Powered-By: Express header exposed — server fingerprinting risk

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | Low |
| **Area** | Security / OWASP A05 Security Misconfiguration |
| **Detected by** | Automated test — `security.api.spec.js` TC-043 |
| **Expected** | `x-powered-by` header absent from all responses |
| **Actual** | `x-powered-by: Express` present on every response |

**Description:**  
All API responses include the `x-powered-by: Express` header. This reveals the backend framework to attackers, enabling targeted exploitation of known Express/NestJS vulnerabilities. Helmet's `hidePoweredBy()` middleware is either not installed or not applied in the NestJS bootstrap.

**Reproduction:**  
```
curl -I http://localhost:4000/api/auth/login -X POST ...
# Response headers include:
# x-powered-by: Express
```


**Fix:** Add `app.use(helmet())` in `main.ts`, or at minimum `app.disable('x-powered-by')`.

---

## BUG-018 — Inspection date field accepts future dates — no business rule enforcement

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | Input Validation / Business Logic |
| **Detected by** | Test suite authoring — TC-111 date boundary analysis (no dedicated automated test yet) |
| **Expected** | HTTP 400 for any date after today |
| **Actual** | HTTP 201 — future date (e.g. `2099-01-01`) stored without error |

**Description:**  
`POST /api/inspections` accepts any ISO date string including dates far in the future (e.g. `2099-12-31`). An inspection represents a physical drone or manual survey event that has already occurred — allowing future dates is semantically incorrect and can lead to reporting anomalies (e.g. upcoming inspections appearing in repair plan calculations, audit logs with future timestamps).

**Code evidence:**  
`backend/src/inspections/dto/create-inspection.dto.ts` — `@IsDateString()` validates format only, no `@MaxDate(new Date())` constraint.

**Reproduction:**  
`POST /api/inspections` with `{ "date": "2099-01-01", ... }` → HTTP 201 — accepted.


**Fix:** Add `@MaxDate(new Date())` or a custom validator that rejects dates after the current date.

---

## BUG-019 — Mass assignment — NestJS ValidationPipe rejects unknown fields with 400 instead of stripping

| Field | Detail |
|---|---|
| **Severity** | Low |
| **Priority** | Low |
| **Area** | API Standards / Developer Experience |
| **Detected by** | Automated tests — `security.api.spec.js` TC-040, `turbines.api.spec.js` TRB-API-014 |
| **Expected** | `201` with unknown fields stripped silently (whitelist-only mode) |
| **Actual** | `400` with generic validation error — no indication which field is the unexpected one |

**Description:**  
The NestJS global `ValidationPipe` is configured with both `whitelist: true` and `forbidNonWhitelisted: true`. This means any request body containing fields not declared in the DTO is rejected with HTTP `400 Bad Request` rather than silently stripped. While this prevents mass assignment attacks, the error response is not descriptive — it does not tell the caller which fields are unexpected. Additionally, some client integrations send extra metadata fields (e.g. audit trail fields) that should be stripped, not rejected.

**Note:** This is a configuration decision, not a security vulnerability. Both `whitelist: true` (strip) and `whitelist + forbidNonWhitelisted: true` (reject) protect against mass assignment. However, the current setting causes client breakage when extra fields are sent, and the API documentation does not communicate this restriction.

**Reproduction:**  
`POST /api/turbines` with `{ ..., "role": "ADMIN" }` → HTTP `400` (not `201` with `role` stripped)

**Expected per strict REST practice:** `201` with unknown fields stripped silently  

**Fix:** Either switch to `whitelist: true` only (strip mode), or update API docs to clearly state unknown fields are rejected.

---

## BUG-020 — GraphQL `InspectionEntity` has no `findings` field — nested query not supported

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | GraphQL Schema / Backend |
| **Detected by** | Automated test — `tests/graphql/queries.spec.js` TC-084 |
| **Expected** | `inspection(id)` resolves nested findings — consistent with REST and GraphQL best practice |
| **Actual** | Field error — callers must make two separate round trips to get inspection + findings |

**Description:**  
The GraphQL schema auto-generated from `InspectionsResolver` exposes `InspectionEntity` with a nested `turbine: TurbineEntity` field (resolved via a `@ResolveField`) but has no `findings` field. This means the natural GraphQL query pattern:

```graphql
query {
  inspection(id: "...") {
    id
    date
    findings {       # ← field does not exist on InspectionEntity
      id
      category
      severity
    }
  }
}
```

fails with a GraphQL field error. To retrieve findings, callers must make a **second separate query** using `findings(inspectionId: "...")`. This is inconsistent with how the REST API works — `GET /api/inspections/:id` returns findings embedded in the response body.

**Code evidence:**  
`backend/src/inspections/entities/inspection.entity.ts` — `InspectionEntity` has no `@Field(() => [FindingEntity])` findings property.  
`backend/src/inspections/inspections.resolver.ts` — no `@ResolveField() findings()` method.  
`backend/src/graphql/schema.gql` (auto-generated):
```graphql
type InspectionEntity {
  id: ID!
  date: DateTime!
  dataSource: DataSource!
  turbineId: String!
  turbine: TurbineEntity    # ← turbine resolved
  inspectorName: String
  rawPackageUrl: String
  createdAt: DateTime!
  # findings field absent
}
```

Compare with `turbine: TurbineEntity` which IS resolved — `TurbinesResolver` has a `@ResolveField` equivalent wired up, but `InspectionsResolver` never wired the equivalent for findings.

**Reproduction:**  
```graphql
POST /graphql
{ "query": "{ inspection(id: \"<id>\") { id findings { id } } }" }
# Response: errors[0].message: "Cannot query field \"findings\" on type \"InspectionEntity\""
```


**Fix:** Add `@ResolveField(() => [FindingEntity]) findings(@Parent() inspection: InspectionEntity)` to `InspectionsResolver`, delegating to `FindingsService.findAll(inspection.id)`. Add the corresponding `@Field(() => [FindingEntity])` property to `InspectionEntity`.

---

## BUG-021 — SSE server does not buffer recent events — late-connecting clients miss broadcasts

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | Real-time / Backend |
| **Detected by** | Automated test — `tests/api/sse.api.spec.js` TC-103 |
| **Expected** | Server buffers last N events and replays to newly connected clients via `Last-Event-ID` |
| **Actual** | One-shot broadcast — clients not fully connected at broadcast time permanently miss the event |

**Description:**  
The SSE endpoint in `repair-plans.controller.ts` uses `SseService.sendEvent()` which calls `res.write()` on all currently connected `Response` objects at the moment of broadcast. If a client connects at the same moment a plan is being generated — e.g. two clients connect concurrently and the server starts broadcasting before all connections are fully established — the late-connecting client misses the event. There is no event buffer, replay mechanism, or `Last-Event-ID` support.

This is observable under concurrent load: when two SSE listeners are started simultaneously alongside a plan generation trigger, one or both listeners may miss the event because their HTTP connection is still being established when the broadcast fires.

**Code evidence:**  
`backend/src/repair-plans/repair-plans.service.ts` — `broadcastPlanGenerated()` iterates over `this.sseService.clients` at the instant of the call. Clients that connect after this point do not receive the event.  
No `Last-Event-ID` header handling in the controller.

**Reproduction steps:**  
1. Open two SSE connections simultaneously  
2. Immediately trigger `POST /api/repair-plans/:id/generate`  
3. Observe: one or both clients may not receive `plan_generated` event


**Impact:** Real-time UI notifications unreliable for clients connecting under load or on slow networks. Multiple users generating plans simultaneously may see inconsistent toast notifications.

---

## BUG-022 — Out-of-order delete returns 500 with no descriptive error message

| Field | Detail |
|---|---|
| **Severity** | High |
| **Priority** | High |
| **Area** | API Error Handling / Backend |
| **Detected by** | Automated tests — `turbines.api.spec.js` TC-009-OOO; `inspections.api.spec.js` TC-015-OOO |
| **Expected** | HTTP 409 with message: "Cannot delete turbine with existing inspections. Delete all inspections first." |
| **Actual** | HTTP 500 — raw Prisma FK error; no actionable message; UI shows generic error toast |

**Description:**  
The correct deletion order in TurbineOps is: Findings → Inspection → Turbine. This mirrors the FK dependency chain in the Prisma schema. When a client attempts to delete a parent resource before deleting its children (e.g. DELETE Turbine before its Inspections, or DELETE Inspection before its Findings), Prisma throws a foreign key constraint violation. The service layer catches nothing — the raw Prisma error propagates and NestJS returns HTTP **500** with a technical database error message.

The API gives the caller no actionable information: no indication that child records exist, no instruction on what to delete first. On the frontend, this surfaces as a generic error toast with no explanation, leaving the user confused about why the delete failed.

**Reproduction steps:**  
1. Create Turbine → create Inspection under it → create Finding under the Inspection  
2. `DELETE /api/turbines/:id` (before deleting inspection/findings)  
3. Observe: HTTP 500 — "Foreign key constraint failed" in response body  
4. Same pattern: `DELETE /api/inspections/:id` before deleting its findings → HTTP 500

- HTTP 409 Conflict with message: `"Cannot delete turbine with existing inspections. Delete all inspections first."`  
- Or: `onDelete: Cascade` on all relations so children are auto-deleted


**Fix:**  
Option A — Cascade: add `onDelete: Cascade` to all child relations in `schema.prisma` and run migration.  
Option B — Guard: in each `remove()` service method, check for child records first and throw `ConflictException` with a descriptive message if any exist.

---

## BUG-023 — No DELETE endpoint for repair plans — users cannot remove a generated plan

| Field | Detail |
|---|---|
| **Severity** | Critical |
| **Priority** | Critical |
| **Area** | API / UX — Feature Gap |
| **Detected by** | Code review + automated test `tests/api/repair-plans.api.spec.js` TC-115 |
| **Expected** | `DELETE /api/repair-plans/:inspectionId` returns 204; UI shows delete confirmation |
| **Actual** | Route does not exist — 404; generated plans including erroneous ones are permanent |

**Description:**  
The repair plans controller exposes only three routes:

```
GET  /api/repair-plans
GET  /api/repair-plans/:inspectionId
POST /api/repair-plans/:inspectionId/generate
```

There is no `DELETE /api/repair-plans/:inspectionId` route. Once a repair plan is generated it cannot be removed through any API or UI interaction. This is a critical usability and data integrity gap for two specific scenarios:

1. **Erroneous generation**: A plan generated by mistake (wrong inspection, test data, stale data) has no recourse — the user is permanently stuck with the plan unless a database admin intervenes directly.
2. **Zero-findings plan**: When all findings are deleted from an inspection and the plan is regenerated, the plan updates to LOW / $0 — which is correct — but the plan record itself remains. There is still no way to fully remove the plan entry from the system. A user who wants to return the inspection to a "no plan generated" state cannot do so.

The UI reflects this gap: the Repair Plan section on the inspection detail page shows the plan card with no Delete button. The `/repair-plans` list page shows rows with no delete action.

**Reproduction steps:**  
1. Create an inspection with one or more findings  
2. `POST /api/repair-plans/:inspectionId/generate` — plan is created  
3. Delete all findings from the inspection  
4. `POST /api/repair-plans/:inspectionId/generate` again — plan updates to LOW / $0  
5. Attempt `DELETE /api/repair-plans/:inspectionId` — observe HTTP 404 (route does not exist)  
6. Navigate to `/repair-plans` in UI — confirm no delete action available on any row  
7. Navigate to `/inspections/:id` — confirm no delete or dismiss action on the plan card

- `DELETE /api/repair-plans/:inspectionId` route exists, protected by `ADMIN` role (or `ADMIN + ENGINEER`)  
- Returns `204 No Content` on success  
- UI shows a Delete button on the plan card (admin/engineer only) with a confirmation dialog  
- After deletion, the inspection detail returns to "No repair plan yet" empty state

- Route does not exist — `DELETE /api/repair-plans/:inspectionId` returns 404  
- No delete option in UI  
- Generated plans, including erroneous zero-findings plans, are permanent without direct DB access

**Fix:**  
Add to `repair-plans.controller.ts`:
```typescript
@Delete('repair-plans/:inspectionId')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(ROLES.ADMIN, ROLES.ENGINEER)
@HttpCode(204)
remove(@Param('inspectionId') inspectionId: string) {
  return this.repairPlansService.remove(inspectionId);
}
```
Add `remove(inspectionId)` to `repair-plans.service.ts` with a `prisma.repairPlan.delete()` call.  
Add delete confirmation dialog to the plan card component on the frontend.

---

## BUG-024 — No `@IsInt` on finding severity — float values accepted and stored

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | High |
| **Area** | Input Validation / Backend |
| **Detected by** | Automated test — `tests/api/findings.api.spec.js` TC-019 |
| **Expected** | HTTP 400 — float severity rejected; only integer 1–5 accepted |
| **Actual** | HTTP 201 — float severity (e.g. `1.5`) stored and used in priority calculations |

**Description:**  
`CreateFindingDto.severity` uses `@IsNumber()` but not `@IsInt()`. Float values such as `1.5`, `2.7`, `4.9` are accepted by the API, stored in PostgreSQL, and used in priority calculations. The business rule defines severity as an integer 1–5. A severity of `1.5` produces undefined priority boundary behaviour and inconsistent repair plan outputs.

**Reproduction steps:**  
1. `POST /api/inspections/:id/findings` with `{ severity: 1.5, category: "EROSION", estimatedCost: 100 }`  
2. Observe HTTP 201 — finding created with `severity: 1.5`  
3. `POST /api/repair-plans/:id/generate` — priority calculated using float severity


**Fix:**  
```typescript
// CreateFindingDto
@IsInt()
@Min(1)
@Max(5)
severity!: number;
```

---

## BUG-025 — Missing security response headers — `X-Content-Type-Options` and `X-Frame-Options` not set

| Field | Detail |
|---|---|
| **Severity** | Medium |
| **Priority** | Low |
| **Area** | Security — HTTP Headers |
| **Detected by** | Automated test — `tests/api/security.api.spec.js` TC-045 |
| **Expected** | Both `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY` present on all responses |
| **Actual** | Both headers absent — Helmet middleware not installed or not applied |

**Description:**  
The NestJS backend does not set `X-Content-Type-Options: nosniff` or `X-Frame-Options: DENY` on API responses. These headers are baseline browser security controls:

- `X-Content-Type-Options: nosniff` — prevents browsers from MIME-sniffing responses away from the declared `Content-Type`, blocking a class of content injection attacks
- `X-Frame-Options: DENY` — prevents the API or any page served from this origin from being embedded in an `<iframe>`, mitigating clickjacking

NestJS with Helmet middleware sets both headers by default. Their absence indicates Helmet is either not installed or not applied to the application.

**Reproduction steps:**  
1. `GET /api/turbines` with any valid token  
2. Inspect response headers  
3. Observe `x-content-type-options` is absent  
4. Observe `x-frame-options` is absent  


**Fix:**  
```typescript
// main.ts
import helmet from 'helmet';
app.use(helmet());
```

---

## BUG-026 — `JwtAuthGuard` crashes on GraphQL context — `req.logIn` is not a function

| Field | Detail |
|---|---|
| **Severity** | High |
| **Priority** | Critical |
| **Area** | Security / GraphQL |
| **Detected by** | Automated tests — TC-031, TC-032, TC-109, TC-113, TC-132 |
| **Expected** | GraphQL resolvers respond with data for authenticated requests |
| **Actual** | Every authenticated GraphQL request returns `INTERNAL_SERVER_ERROR` — `req.logIn is not a function` |

**Description:**  
`JwtAuthGuard` extends Passport's `AuthGuard('jwt')`. When Passport validates a token it calls `req.logIn()` on the request object as part of its session serialisation flow. On REST endpoints the Express request object has `logIn` wired up by Passport middleware. On GraphQL requests the `req` object injected via `context: ({ req }) => ({ req })` in `app.module.ts` is the raw Express request but Passport's session initialisation is not applied in the GraphQL context — so `req.logIn` is `undefined`. This causes an `INTERNAL_SERVER_ERROR` on **every authenticated GraphQL query**, returning `"Cannot read properties of undefined (reading 'logIn')"` instead of executing the resolver.

**Code evidence:**  
`app.module.ts` line 25 — `context: ({ req }) => ({ req })` — no Passport session context  
`jwt-auth.guard.ts` — `extends AuthGuard('jwt')` — inherits Passport session call  
`turbines.resolver.ts` line 13 — `@UseGuards(JwtAuthGuard, RolesGuard)` — guard applied to all resolver methods

**Steps to reproduce:**  
1. POST `http://localhost:4000/graphql` with a valid JWT in `Authorization: Bearer <token>`  
2. Body: `{ "query": "query { turbines { id } }" }`  
3. Observe: HTTP 200, body `{ "errors": [{ "message": "Cannot read properties of undefined (reading 'logIn')" }] }`  
4. Same token on `GET /api/turbines` with same `Authorization` header → HTTP 200, returns data correctly


**Fix:**  
Override `handleRequest` in a dedicated `GqlAuthGuard` that skips the session `logIn` call:
```typescript
@Injectable()
export class GqlAuthGuard extends AuthGuard('jwt') {
  getRequest(context: ExecutionContext) {
    const ctx = GqlExecutionContext.create(context);
    return ctx.getContext().req;
  }
  handleRequest(err: any, user: any) {
    if (err || !user) throw err || new UnauthorizedException();
    return user; // skip req.logIn()
  }
}
```
Replace `JwtAuthGuard` with `GqlAuthGuard` in all resolvers.

---

## Summary Table

| Bug ID | Title | Severity | Priority | Area | Found By |
|---|---|---|---|---|---|
| BUG-001 | No cascade delete Turbine → Inspections — DELETE returns 500 | High | Critical | Data Integrity | Code review |
| BUG-002 | MongoDB audit failure silently swallowed | High | High | Observability | Code review |
| BUG-003 | Dual applySeverityRule — different behaviour | High | Critical | Business Logic | Code review |
| BUG-004 | SSE /api/events has no authentication | High | Critical | Security | Code review + TC-030 |
| BUG-005 | No cascade delete Inspection → Findings — DELETE returns 500 | Critical | Critical | Data Integrity | Code review + TC-015 |
| BUG-006 | No @Min(0) on estimatedCost — negatives accepted | Medium | High | Input Validation | TC-019 |
| BUG-007 | No @MaxLength on name/notes — unbounded input | Medium | High | Input Validation | Code review |
| BUG-008 | Float overflow on large estimatedCost — display broken | Medium | High | Data Display | Code review |
| BUG-009 | No pagination on list endpoints | Medium | Low | Performance | Code review |
| BUG-010 | JWT no refresh — 7-day hard expiry | Medium | Low | Security | Code review |
| BUG-011 | No edit/delete on turbine detail page | Low | Low | UX | Exploratory |
| BUG-012 | Inspection date overlap — timezone edge case | Medium | High | Business Logic | Code review |
| BUG-013 | No Prisma + MongoDB transaction | Medium | High | Data Consistency | Code review |
| BUG-014 | rawPackageUrl no URL validation — SSRF risk | Medium | High | Security | TC-041 |
| BUG-015 | Non-standard HTTP codes — login 201, delete 200+true | Medium | Low | API Standards | TC-001, TC-006 |
| BUG-016 | Concurrent duplicate inspection — race condition | High | Critical | Data Integrity | TC-037 |
| BUG-017 | X-Powered-By: Express header exposed | Medium | Low | Security | TC-043 |
| BUG-018 | Inspection date accepts future dates | Medium | High | Input Validation | TC-013 |
| BUG-019 | ValidationPipe rejects unknown fields with 400 vs stripping | Low | Low | API Standards | TC-040 |
| BUG-020 | GraphQL InspectionEntity missing findings field | Medium | High | GraphQL Schema | TC-084 |
| BUG-021 | SSE no event buffer — late-connecting clients miss broadcasts | Medium | High | Real-time | TC-103 |
| BUG-022 | Out-of-order delete returns 500 with no descriptive error message | High | High | API Error Handling | TC-009-OOO, TC-015-OOO |
| BUG-023 | No DELETE endpoint for repair plans — generated plans cannot be removed | Critical | Critical | Feature Gap / UX | TC-115 |
| BUG-024 | No @IsInt on finding severity — float values accepted | Medium | High | Input Validation | TC-019 |
| BUG-025 | Missing X-Content-Type-Options and X-Frame-Options headers | Medium | Low | Security | TC-045 |
| BUG-026 | JwtAuthGuard crashes on GraphQL context — req.logIn is not a function | High | Critical | Security / GraphQL | TC-031, TC-032, TC-109, TC-113, TC-132 |
