# Test Strategy — TurbineOps Lite

**Purpose:** Define testing approach, scope, prioritisation, and quality gates before the test execution phase.  
**Audience:** QA, development, and delivery leads.  

---

## 1. Scope

### In scope

| Area | Coverage intent |
|---|---|
| API validation | REST behaviour, status codes, inputs, and domain rules |
| GraphQL | Reads, writes, and role checks aligned with REST |
| UI | Screens, navigation, role-based controls, toast and error messages |
| UX | Layout, labels, accessibility, visual checks on key pages |
| Functional | End-to-end flows across core domains |
| Cross-browser | Agreed primary and secondary browser on critical paths |
| Database consistency | Stored data, relationships, and audit behaviour |
| Scoped security | Scoped — refer Section 10 |
| Performance | Scoped — refer Section 11 |
| Mobile view | Responsive layout via viewport emulation in browser |

### Out of scope

| Area | Rationale |
|---|---|
| Unit tests | Development-owned; No code access/repo access to strategies Unit cases, hence scoped out the BlackBoc testing — refer Section 4 |
| Full cross-browser matrix | Primary and secondary browsers only |
| Load / stress in CI | Not a merge gate |
| Full security programme | Probes only — not penetration testing or full OWASP programme |
| wrk2 in CI | Run separately for benchmark baselines |
| Infrastructure / platform ops | Out of test-strategy ownership |

---

## 2. Test Technology Stack

| Tool | Use |
|---|---|
| **Playwright** | API, GraphQL, and E2E automation (JavaScript); traces, screenshots, video on failure |
| **Chromium** | Primary browser |
| **Firefox** | Secondary browser |
| **Allure** | Primary reporting — `docs/Deliverables/reports/allure-report/` |
| **Playwright HTML reporter** | Secondary report — trace and artifact debugging |
| **Docker Compose** | Local SUT — `docs/turbineops-demo-main/` |
| **GitHub / GitHub Actions** | Source control; CI — smoke, API/GraphQL, E2E |
| **wrk2** | Manual HTTP load baselines — outside CI (Section 11) |
| **Claude Code** | Agentic runs — Test Architect, Lead Test, PR Review ([`AGENTIC_WORKFLOW.md`](AGENTIC_WORKFLOW.md)) |
| **Cursor** | IDE agents, inline edits, debugging |
| **Playwright MCP** | Live DOM exploration, locator extraction, failure re-check |

---

## 3. Testing Pyramid

Distribution of automated effort (approximate). Wider at the bottom = more coverage; narrow at the top = targeted checks.

```
                    /\
                   /  \
                  / E2E\        ~25%
                 / UI/UX \
                / Functional\
               /--------------\
              /    GraphQL     \   ~10%
             /------------------\
            /     API Layer      \  ~65%
           /   (Integration)      \
          /________________________\
```

| Layer | Share of automation | What it covers |
|---|---|---|
| API (integration) | ~65% | REST contracts, business rules, RBAC, scoped security and performance probes, data consistency |
| GraphQL | ~10% | Queries, mutations, RBAC parity with REST |
| E2E | ~25% | UI/UX, functional journeys, toasts and errors in the browser, mobile viewport, cross-browser smoke paths |

Heavier API share matches risk prioritisation (Section 5): critical rules live server-side; E2E confirms what users see.

---

## 4. Unit vs Integration vs E2E

| Level | In this strategy? | Plain-language summary |
|---|---|---|
| **Unit** | No | Developers test individual functions with mocks — fast, isolated, not part of this engagement |
| **Integration (API / GraphQL)** | Yes — main layer | Hit the real running app and database; prove APIs and rules work together |
| **E2E** | Yes — focused | Use a real browser to walk through screens and confirm the product behaves for each role |

### Integration (API) — validation focus

- Correct HTTP codes and error bodies  
- Valid and invalid inputs, including boundaries  
- Domain rules and conflicts  
- Who can call what (RBAC)  
- Login and token handling  
- Data saved and read back correctly  
- GraphQL matches REST access expectations  
- Security and performance probes listed in Sections 10 and 11  

### E2E — validation focus

- Sign-in and session in the browser  
- Create / read / update / delete journeys  
- Labels, navigation, toast notifications, and on-screen error messages 
- Buttons and actions shown or hidden by role  
- Conflict and validation messages the user actually sees  
- Realtime UI feedback where the product exposes it  
- Empty states, read-only roles, and alternate paths  
- Mobile layout and cross-browser smoke paths  

---

## 5. Risk-Based Prioritisation

Derived from the PRD and domain understanding. Drives pyramid weighting and where test cases get depth first.

### Impact × probability - priority [Reference]

|  | Low probability | Medium probability | High probability |
|---|---|---|---|
| **High impact** | P2 | P1 | P1 |
| **Medium impact** | P3 | P2 | P2 |
| **Low impact** | P3 | P3 | P3 |

### Risk focus areas

| Priority | Risk area | Why test here |
|---|---|---|
| **P1** | Role bypass (API or UI) | Wrong person can change or delete operational data |
| **P1** | Business rules not enforced (severity, overlap, priority) | Bad data drives wrong maintenance decisions |
| **P1** | Auth weakness (bad or missing tokens) | Account or data compromise |
| **P2** | REST vs GraphQL permission mismatch | Hidden way to bypass intended access |
| **P2** | Concurrent duplicate writes | Race breaks uniqueness when DB does not enforce it |
| **P2** | Delete / cascade ordering | Failed deletes, orphans, or server errors |
| **P2** | Realtime / notification not shown | User misses generated work |
| **P2** | API result does not match UI | User trusts the wrong screen |
| **P2** | Audit trail gaps | Compliance and traceability risk |
| **P2** | Timezone / date boundaries | Off-by-one on scheduling rules |
| **P2** | Injection and unsafe input handling | Security defects in text and URL fields |
| **P3** | Unbounded lists or large payloads | Slowdown as data grows |
| **P3** | Cosmetic / copy drift | Trust and polish, not core function |

---

## 6. Test Categorisation

### Test case priority 

| Priority | Definition |
|---|---|
| **Critical** | Business blocker — core flow or security control; failure blocks release |
| **High** | Feature or functional blocker — important path broken but not entire suite |
| **Low** | Cosmetic, UI polish, consistency — does not block core operation |

### Functional vs non-functional

| Type | Includes |
|---|---|
| **Functional** | UI, UX, E2E journeys, API/GraphQL behaviour, RBAC, CRUD, business rules, realtime flows |
| **Non-functional** | Implemented security probes, implemented performance checks, accessibility, visual regression, cross-browser stability |

### Test case tags

| Tag | When used |
|---|---|
| **@smoke** | Business blockers — system up, auth, one path per critical domain |
| **@sanity** | Broader functional checks after a scoped fix or in test/stage |
| **@regression** | Full automated scope — all layers and non-functional depth |

A test case may carry one or more tags. **@regression** includes everything tagged **@sanity** and **@smoke**; **@sanity** includes **@smoke**.

---

## 7. Bug Categorisation

### Bug priority

| Priority | Definition |
|---|---|
| **Critical** | Production or release blocker — data loss, security breach, core flow unusable |
| **High** | Major feature broken; workaround difficult; material user impact |
| **Low** | Minor defect, cosmetic, or low user impact |

### Severity (adjusts priority when non-obvious)

| Severity | Meaning | Effect on priority |
|---|---|---|
| **Critical** | Safety, security, or data-integrity threat | Escalates to Critical priority |
| **High** | Core function wrong for many users | At least High priority; may elevate Critical |
| **Medium** | Incorrect behaviour with workaround | Typically High or Low depending on visibility |
| **Low** | Cosmetic or rare edge | Typically Low priority |

**Rule:** Priority = urgency to fix; severity = harm to users and system. A subtle bug that badly hurts experience (wrong severity shown, silent wrong priority, missing toast) should be **High severity** and bumped in priority.

---

## 8. SOP for Test failures

When an automated or manual test fails, follow these steps before logging or escalating a defect:

| Step | Action |
|---|---|
| 1 | **Retry** — re-run the failed test once to rule out flake |
| 2 | **API check** — reproduce the API call with the same role and payload; compare status and body to expected |
| 3 | **UI state** — confirm on-screen result (toast, inline error, RBAC visibility) matches expected |
| 4 | **Existing vs new** — check whether the failure is already known in another environment (stage/pre-prod) or newly introduced in this build |
| 5 | **Logs** — review application logs, Playwright trace, and CI/Allure attachments |
| 6 | **Data correctness** — verify test data setup/teardown and persisted records match expectations |

Then classify the defect per Section 7 and assess sign-off impact per Section 12 (reliability thresholds).

---

## 9. RBAC Expectations

### Capability model

| Capability | ADMIN | ENGINEER | VIEWER |
|---|---|---|---|
| Read domain resources | Yes | Yes | Yes |
| Create / update | Yes | Yes | No |
| Delete | Yes | No | No |
| Admin-only routes and tools | Yes | No | No |
| GraphQL mutations (write) | Yes | Yes | No |

### UI visibility (aligned with API)

| Surface | ADMIN | ENGINEER | VIEWER |
|---|---|---|---|
| Write actions (add, edit) | Shown | Shown | Hidden |
| Delete actions | Shown | Hidden | Hidden |
| Generate / mutate high-impact artefacts | Shown | Shown | Hidden |
| Admin navigation and pages | Shown | Blocked | Blocked |

**Parity rule:** No write in REST, GraphQL, or UI for a role that is read-only.

**Known gap:** Streaming endpoints without auth — probe, log, and track; do not treat as pass-by-default.

---

## 10. Security Testing Scope

Automation covers the concepts below only — not a full security assessment.

| Concept implemented | What we check |
|---|---|
| Broken access control | Unauthenticated calls to protected routes return unauthorized |
| JWT handling | Tampered tokens (wrong algorithm, wrong secret, malformed, missing header) rejected |
| Injection — SQL | SQL-like strings in login and text fields do not break or expose data |
| Injection — NoSQL / XSS | Payloads in notes stored safely; no execution or crash |
| Auth enumeration | Same error for wrong password and unknown user |
| Insecure design | Unauthenticated access to streams documented when found |
| Misconfiguration | Security-related response headers; server fingerprint headers |
| Data integrity | Extra fields on create rejected; unsafe optional URL values probed |

---

## 11. Performance Testing Scope

### In automation

| Concept implemented | What we check |
|---|---|
| API response time | Core list, auth, health, and repair-plan paths within agreed millisecond limits |
| Concurrency — read | Multiple parallel reads all succeed without server errors |
| Concurrency — write | Parallel duplicate creates — only one success where business rule applies |

### wrk2 (outside CI)

| Aspect | Detail |
|---|---|
| **What it is** | HTTP load tool for sustained RPS and latency percentiles |
| **How used** | Run manually when the environment is healthy — not in GitHub Actions |
| **Purpose** | Baseline throughput and P95 on representative read paths before release |
| **Not in scope** | Stress-to-failure, soak tests, production load |

---

## 12. Edge Cases and Reliability

### Reference document

Edge and coverage breadth are taken from **`docs/Reference Docs/Test Approach & Coverage reference.pdf`**. Per feature, apply only what fits. The reference groups below guide test design; heuristics in the next subsection narrow scenarios.

**Functional:** E2E and acceptance criteria; field validation (min/max, empty, null, mandatory, paste, types); negative and “what if” paths; navigation; session/cache; data lifecycle; roles and permissions; API functional and negative cases; dependent features.

**Usability:** UI/UX alignment; accessibility; notifications (toast, prompts, errors); context-appropriate copy.

**Interface:** Web/mobile layout, viewport sizes, transitions and loading states, timeouts and messages.

**Database:** CRUD; schema and impacted tables; read/write values; keys and relationships.

**Compatibility:** Cross-browser (within project browser list); mobile viewport; network not simulated in this suite.

**Performance (reference):** Page/API response time — automated checks per Section 11; stress/load via wrk2 only.

**Security (reference):** Token validation; browser back/forward; XSS-style input — automated probes per Section 10.

**API (reference):** Empty/null; invalid inputs; auth with valid/invalid tokens; descriptive errors; audit behaviour where observable.

**Automation (reference):** Feasibility for UI/API automation — implemented via Playwright stack.

### Heuristics applied

| Heuristic | Application |
|---|---|
| **SFDIPOT** | Data variants (whitespace, null); time/timezone boundaries; concurrent operations; external URLs in optional fields |
| **Consistency oracles** | REST vs GraphQL RBAC; API vs UI labels and badges; totals vs line items |
| **Boundary / risk** | Threshold values; minimal rule triggers; empty collections; delete order vs foreign keys |

### Reliability — go / no-go thresholds

| # | Metric | Threshold |
|---|---|---|
| 1 | Overall automated test pass rate | > 95% |
| 2 | Automation flakiness | < 3% |
| 3 | Critical bugs found during the test cycle | > 5 |
| 4 | Critical bugs open at sign-off | 0 |
| 5 | Smoke suite pass rate (on build receipt) | > 99% |
| 6 | Full regression suite pass rate | > 95% |
| 7 | Open bugs in Critical or High priority | 0 |

Failure on any row blocks sign-off unless stakeholders accept a documented waiver.

---

## 13. CI and Execution Strategy

| Tag / run | When it runs | Environment |
|---|---|---|
| **@smoke** | When a build is received and when a patch is pushed | CI / dev pipeline |
| **@sanity** | When a bug fix is scoped to a specific area — validates that fix and nearby flows | Test and stage |
| **@regression** | In parallel mid-sprint; again before pre-prod and prod promotion | Pre-prod and prod |

**Execution flexibility:** Runs can be triggered by layer (API, GraphQL, E2E), feature area, test-case tag, or environment profile.

**Reporting:** Allure reports are published and shared with stakeholders after runs.

**PR review agent:** On test-suite pull requests, an agentic reviewer assists human reviewers (conventions and checklist) — comments only; merge decision stays with the lead.

**Outside CI:** wrk2 and other manual benchmarks.

---

## 14. Assumptions and Constraints

| # | Assumption / constraint |
|---|---|
| 1 | Application runs locally via containers; no dedicated staging tenant for this engagement |
| 2 | Test data via APIs and fixtures — no direct DB seeding in the test layer |
| 3 | Role auth state generated once per run and reused |
| 4 | Teardown deletes children before parents (FK order) |
| 5 | Streaming tests need the full stack running |
| 6 | GraphQL playground/introspection depends on environment |
| 7 | Audit completeness inferred only where the API exposes behaviour |
| 8 | Optional URL fields — behaviour probed, not assumed |
| 9 | Mobile = viewport emulation only |
| 10 | Cross-browser = two browsers in Section 2 |
| 11 | Application unit tests are complementary, not part of this sign-off |
| 12 | wrk2 is advisory unless leadership promotes it to a gate |
| 13 | Risk list and edge-case catalogue updated when PRD or domain rules change |
| 14 | Test counts and steps live in `TEST_CASES.md` / `TEST_CASES.csv` |

---

## 15. Product Understanding

TurbineOps Lite is a wind turbine inspection, monitoring, and repair-tracking tool for field operations teams. Before writing a single test case, the application was explored end-to-end as each user persona to build genuine product intuition — not just contract coverage.

### What the product does

| Domain | Core behaviour |
|---|---|
| Turbines | Central asset registry — each turbine has location, manufacturer, and MW rating; all inspection history is attached here |
| Inspections | Physical survey events (drone or manual) tied to a turbine and date; carry optional inspector name and raw data package URL |
| Findings | Defects discovered during an inspection — category, severity 1–5, estimated repair cost, notes; drive the repair plan |
| Repair plans | Auto-generated from findings — priority (HIGH / MEDIUM / LOW) from max severity; cost summed; snapshot frozen at generation time; regenerable as findings change |

### Three user personas — why they matter for testing

| Role | What they can do | Key test risk |
|---|---|---|
| **ADMIN** | Full CRUD on all entities; /admin dashboard; generate and regenerate plans; delete everything | Any role-bypass on delete or admin route is a Critical defect |
| **ENGINEER** | Create and update turbines, inspections, findings; generate plans; no delete | Engineer-delete returning 403 is a core RBAC assertion; missing Delete button in UI is equally required |
| **VIEWER** | Read-only across all entities; no /admin page; no action buttons | Viewer seeing a Create or Delete button is a UI RBAC failure even if the API correctly blocks the call |

### Product insights that shaped this strategy

1. **Severity drives maintenance decisions** — a BLADE_DAMAGE finding with "crack" at low severity is a safety signal, not just a validation rule. The dual `applySeverityRule` bug (BUG-003) — API rejects but repair plan silently upgrades severity — was only findable through product reasoning, not contract testing alone.

2. **Repair plan has no recovery path** — no delete endpoint, no UI dismiss. An engineer who generates a plan on wrong data is permanently stuck without DB access. Logged as Critical (BUG-023) because the product offers no recourse.

3. **Real-time notifications are trust signals** — the SSE toast is the only feedback that tells a user their plan generation completed. If it misfires or misses clients (BUG-021), users repeat actions or miss critical updates. Tested as a first-class feature.

4. **Delete order mirrors real operational behaviour** — the dependency chain Turbine → Inspection → Finding → Repair Plan is not just a schema constraint; it reflects how field teams retire incorrect records. Out-of-order delete testing was driven by this operational reality, not just boundary coverage.

5. **The /admin panel is a hard trust boundary** — live stat counts and user table give admins operational confidence. Blocking non-admin roles is a security requirement, not cosmetic routing.

---