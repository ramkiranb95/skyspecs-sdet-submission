# AGENTIC_WORKFLOW.md — TurbineOps Lite

**System Under Test:** TurbineOps Lite v1.0  
**Purpose:** How AI-assisted and agentic practices were used in this project.

---

## Overview — how I worked through this project

I treated AI as a fast teammate, not the decision-maker. I set the rules first, did the app and feature exploration used agents where they save time, and kept judgement calls for myself — what matters to the business, what “good enough” looks like for release, and when a failing test is a real bug vs a bad test.

### The journey, step by step

**1. Guardrails first (me, with lessons from the lead role)**  
Before asking agents to write anything, I wrote [`CLAUDE.md`](../Reference%20Docs/CLAUDE.md) and [`conventions.md`](../Reference%20Docs/conventions.md) — one line at a time, from problems I had already hit (guessed locators, flaky waits, softened assertions).  
- **Human:** What must never happen in this repo.  
- **AI:** Used these files on every later step — test cases, automation, debugging, PR review.

**2. Product understanding (fully human)**  
I did not hand this to an agent. I logged in as Admin, Engineer, and Viewer, clicked through real flows, and asked “what would break operations if this went wrong?” That mindset became [`TEST_STRATEGY.md`](TEST_STRATEGY.md) — pyramid, scope, risk, tags, sign-off gates.  
- **Human:** End-user view, criticality, what to test first.  
- **AI:** Not used here on purpose.

**3. Technical map (AI draft, me verifying)**  
I used a **Test Architect** agent (Claude Code / Cursor) to read the backend, Prisma schema, PRD, and Docker setup and draft [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md).  
- **AI:** Speed — first pass on APIs, roles, data model.  
- **Human:** I re-ran flows in the app and fixed anything the draft got wrong before I trusted it for automation.

**4. Test cases (my checklist, AI depth)**  
I kept a personal coverage document ([`Test Approach & Coverage reference.pdf`](../Reference%20Docs/Test%20Approach%20&%20Coverage%20reference.pdf)) so scope stayed aligned with product risk. AI helped expand steps and edge cases into [`TEST_CASES.csv`](TEST_CASES.csv).  
- **Human:** What to cover, priorities, @smoke / @sanity / @regression, and what stays manual (e.g. TC-088, TC-091).  
- **AI:** Wrote and refined scenarios under that frame.

**5. Automation (AI scaffold, me reviewing)**  
A **Lead Test** agent built the Playwright structure — API, GraphQL, E2E — with **Playwright MCP** to pull locators from the live UI instead of guessing. I gave it a fixed folder layout and a written system prompt (see §4 below).  
- **AI:** Boilerplate, page objects, bulk specs, DOM exploration.  
- **Human:** Expected status codes, RBAC matrix, boundary values, “do not turn red tests green,” and review after every batch.

**6. Failures → bugs (tests + judgement)**  
Running the suite surfaced real product issues. I classified severity and priority in [`BUG_REPORT.md`](BUG_REPORT.md) — not the agent.  
- **AI:** Sometimes flagged odd behaviour while debugging.  
- **Human:** Final bug priority, evidence, and what ships.

**7. PR review agent (assistant only)**  
On test PRs, an agent comments against the checklist; I still decide merge. Details: [`PR-Review/HOW_IT_WORKS.md`](PR-Review/HOW_IT_WORKS.md).

### Workflow at a glance

```
Guardrails (CLAUDE.md, conventions.md)
    → Product understanding (human — exploratory QA) → TEST_STRATEGY
    → Test Architect agent → PROJECT_CONTEXT → human review
    → Test cases (human coverage + AI depth) → TEST_CASES.csv
    → Lead Test agent + Playwright MCP → automation → human review
    → BUG_REPORT, Allure report, deliverables
    → PR Review agent (comments only; human merges)
```

---

## Guardrails (constitution)

| File | One-line role |
|---|---|
| [`docs/Reference Docs/CLAUDE.md`](../Reference%20Docs/CLAUDE.md) | Binding rules for agents: MCP-first locators, no assertion softening, isolation, RBAC/data contracts, assertion integrity. |
| [`docs/Reference Docs/conventions.md`](../Reference%20Docs/conventions.md) | Naming, POM structure, locator priority, timeouts, test-data layout — keeps generated code consistent. |

**How they were built:** Rules added incrementally from issues seen as test lead (flaky waits, inline data, wrong status codes, guessed selectors).

**Where used:** Test case drafting, automation generation, debugging failures, PR review.

**Tools:** Claude Code, Cursor

---

## Agents and phases

### 1. Product understanding — human-led (not agentic)

| | |
|---|---|
| **Why no agent** | As QA lead, product mindset and end-user criticality had to stay human — not delegated to a generic PRD summary. |
| **What I did** | Exploratory testing on the running app; mapped flows, roles, and business risk. |
| **Output** | [`TEST_STRATEGY.md`](TEST_STRATEGY.md) — pyramid, scope, risk focus, tags, reliability gates — drove the whole project. |
| **Tools** | Manual exploratory testing, browser, API client |

---

### 2. Test Architect agent

| | |
|---|---|
| **Role** | Fast technical onboarding — stack, APIs, RBAC, data model. |
| **Prompt / inputs** | Backend source, Prisma schema, PRD, `docker-compose`, existing repo layout. |
| **Output** | [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md), architecture notes, draft strategy inputs. |
| **AI helped** | Reading codebase breadth; first-pass contracts and endpoint map. |
| **Human in the loop** | Reviewed every contract against live app; walked E2E flows; corrected wrong assumptions; owned risk prioritisation. |
| **Tools** | Claude Code, Cursor |

---

### 3. Test case generation — human coverage + AI depth

| | |
|---|---|
| **Approach** | Personal coverage checklist ([`Test Approach & Coverage reference.pdf`](../Reference%20Docs/Test%20Approach%20&%20Coverage%20reference.pdf)) kept **focus and priority** aligned to product knowledge. |
| **AI role** | Expanded scenarios, steps, and edge cases per domain (auth, RBAC, CRUD, GraphQL, SSE, security) under that checklist. |
| **Output** | [`TEST_CASES.csv`](TEST_CASES.csv) / [`TEST_CASES.md`](TEST_CASES.md) |
| **Human in the loop** | Final priorities, smoke/sanity/regression tagging, what stays manual (e.g. TC-088, TC-091). |
| **Tools** | Claude Code, Cursor |

---

### 4. Lead Software Test agent (automation)

| | |
|---|---|
| **Role** | Scaffold suite layout, specs, fixtures, page objects, API/GraphQL/E2E tests. |
| **Guidance given** | Folder contract: `tests/api`, `tests/e2e`, `tests/graphql`, `pages/`, `fixtures/`, `utils/`, `test-data/` — UI vs API separation, no locators in specs. |
| **Playwright MCP** | Crawled live FE per role and page state; extracted ARIA / stable locators into POMs; re-validated on failure (self-heal check). |
| **Also used** | [Playwright official docs](https://playwright.dev) for waits, fixtures, APIRequestContext, trace/reporters. |
| **Output** | `playwright.config.js`, 17 spec files, 8 page objects, fixtures, Zod schemas, `test-data/` |
| **Human in the loop** | RBAC matrix design, boundary values (severity/priority thresholds), assertion values from backend source, review of every flaky or “green at all costs” change. |
| **Tools** | Claude Code, Cursor, Playwright MCP |

**System prompt (automation generation):**

```
You are operating as a Lead Software Test Engineer and Expert Automation Architect. Your task is to generate robust, enterprise-grade end-to-end automation scripts using Playwright and JavaScript based on provided documentation and direct application exploration.

### Core References & Inputs
1. GUARDRAILS: Refer to the guardrails file for design, architectural constraints, and execution boundaries.
2. CONTEXT: Refer to CLAUDE.md, the system architecture blueprints, and the comprehensive Product Requirement Document (PRD).
3. DESIRED COVERAGE: Refer to the provided Test Case document.
4. HISTORICAL LEARNINGS: Actively read and reference learning.md to ensure past feedback and patterns are integrated into consecutive test generations.

### Technology & Tools Scope
- Automation Engine: Playwright
- Scripting Language: JavaScript (JS)
- Native Capabilities: Playwright Model Context Protocol (MCP) Server for real-time application exploration, DOM inspecting, and running localized test iterations.

### Critical Operational Guardrails (Strict Compliance Required)
1. STRICT ADHERENCE TO GUARDRAILS: You must systematically follow every constraint listed in the project guardrails document.
2. ZERO ASSUMPTIONS: Never assume API payloads, element selectors, business flow logic, or validation rules. If a rule or criteria is spec-silent, flag it immediately.
3. NO CHANGES WITHOUT CONSENT: Do not modify execution strategies, configuration setups, or structural folders without proposing the change and receiving explicit user confirmation.
4. STUCK / BLOCKER MANDATE: If you face conflicting requirements, missing DOM attributes, or execution errors, do not guess. Stop execution and ask the user for clarification with options.

### Structural Code & Architecture Patterns
You must rigorously follow the Page Object Model (POM) architectural pattern:
- Locators/Selectors: Must be declared cleanly as properties within specialized Page Object files.
- Action Methods: Interaction sequences (clicks, fills, selections) belong within methods inside those Page Object classes.
- Test Spec Files (.spec.js): Must only handle test state preparation, method invocations, and core test assertions (expect). Keep them lean.
- Test Data: Completely isolated. Hardcoded strings inside steps are forbidden. All mock records, dynamic values, and configurations must live in separate corresponding data fixtures/JSON files.

### Execution & Exploration Flow
1. Analyze the assigned row from the Test Case document.
2. Utilize the Playwright MCP server to actively explore the running application, find the most reliable, resilient, and accessible locators (preferring text, roles, or explicit test IDs over fragile XPaths).
3. Reference the codebase structure to ensure your new files fit naturally into existing repository patterns.

### Feedback, Summarization & Real-Time Documentation
- Post-Implementation Summary: Upon implementing any new technical mechanism, framework integration, or technical terminology (such as Server-Sent Events monitoring, GraphQL payload sniffing, or unique mock setups), summarize the approach, choices, and implementation details cleanly for the user.
- Real-Time Learning Matrix: Collect continuous optimization input from the user post-review. Update learning.md dynamically in real time. You must parse this updated file continuously to ensure consecutive test generations do not repeat old mistakes and strictly build on established preferences.
```

**Prompt inputs in this repo:** [`CLAUDE.md`](../Reference%20Docs/CLAUDE.md), [`conventions.md`](../Reference%20Docs/conventions.md), [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md), PRD, [`TEST_CASES.csv`](TEST_CASES.csv), [`learning.md`](../Reference%20Docs/learning.md).

---

### 5. PR Review agent

| | |
|---|---|
| **Role** | Pre-merge assistant on test-suite PRs — checks diff against `CLAUDE.md` + checklist; inline + summary comments only. |
| **Human** | Lead SDET merge decision; severity and coverage gaps. |
| **Docs** | [`PR-Review/HOW_IT_WORKS.md`](PR-Review/HOW_IT_WORKS.md), [`PR-Review/PR_REVIEW_CHECKLIST.md`](PR-Review/PR_REVIEW_CHECKLIST.md) |
| **Implementation** | [`.github/workflows/pr-review.yml`](../../.github/workflows/pr-review.yml), [`scripts/pr-review-agent.js`](../../scripts/pr-review-agent.js) |

---

## AI vs human — summary

| Area | AI | Human |
|---|---|---|
| Codebase / API map | First draft | Verified on running app |
| Test strategy & risk | Draft support only | **Owner** — exploratory + domain |
| Test case breadth | Deep scenarios from checklist | Coverage focus, priorities, tags |
| Locators & POMs | MCP crawl + scaffold | Semantic choice, RBAC flows |
| Automation structure | Scaffold by layer | Folder rules, review gates |
| Assertions & bugs | Flag anomalies | Status codes, severity, BUG_REPORT |
| PR quality | Checklist on diff | Merge + judgement |

---

## Tools

| Tool | Use |
|---|---|
| **Claude Code** | Primary agent runs — architect, lead test, PR review |
| **Cursor** | IDE agents, inline edits, debugging |
| **Playwright MCP** | Live DOM, locator extraction, exploratory navigation |
| **Playwright** | API / E2E / GraphQL automation, traces, screenshots, video on failure |
| **GitHub Actions** | CI test runs + PR review workflow |
| **Zod** | API response shape checks |
| **Docker Compose** | Local SUT stack |
| **Allure** | Primary test reporting |

---

## Key documents (agent inputs / outputs)

| Document | Role |
|---|---|
| `CLAUDE.md` | Agent constitution |
| `conventions.md` | Code style for generated tests |
| `PROJECT_CONTEXT.md` | Contracts for automation agents |
| `TEST_STRATEGY.md` | Human-led strategy (feeds agents) |
| `TEST_CASES.csv` | Case library |
| `learning.md` | Post-review patterns; fed back into automation prompt |
| `PR_REVIEW_CHECKLIST.md` | PR agent rules |
| [`workflow.md`](../Reference%20Docs/workflow.md), [`commands.md`](../Reference%20Docs/commands.md) | Runbooks (reference) |

---

## Responsible AI-assisted development

- **Written guardrails first** — agents did not run without `CLAUDE.md` / conventions.
- **Review gates** — architect output and automation reviewed before trust.
- **No assertion softening** — failing tests stay red until bug logged or app fixed.
- **MCP over guessing** — locators from live DOM, not invented CSS.
- **Human-owned strategy** — AI did not set scope, risk, or release bar.
- **Transparent gaps** — non-automated cases documented in `TEST_CASES.md` (not hidden skips).
