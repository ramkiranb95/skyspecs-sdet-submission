# Agentic PR Reviewer — How It Works

**System:** TurbineOps Lite Test Suite  
**Persona:** Senior Test Architect  
**Trigger:** Automatic on every PR targeting `main` or `master` that touches test-suite files

---

## Overview

When a PR is raised, a Claude-powered agent acts as a Senior Test Architect. It reads the PR description and the full diff, applies the rules in `CLAUDE.md` and `PR_REVIEW_CHECKLIST.md`, and posts:

- **Inline comments** on specific diff lines — what the issue is and a concrete suggested fix
- **A top-level summary comment** — P1/P2/P3 violation counts, verdict, highlights, and critical findings

The agent does not approve or reject. It comments only. The Lead SDET makes the final merge decision.

---

## File Map

| File | Purpose | Must stay at this path |
|---|---|---|
| [`.github/workflows/pr-review.yml`](../../../.github/workflows/pr-review.yml) | GitHub Actions trigger — fires on PR open/update | Yes — GitHub requires this location |
| [`scripts/pr-review-agent.js`](../../../scripts/pr-review-agent.js) | Node.js agent — fetches diff, calls Claude API, posts comments | Yes — referenced by the workflow at `scripts/pr-review-agent.js` |
| [`docs/Deliverables/PR-Review/PR_REVIEW_CHECKLIST.md`](PR_REVIEW_CHECKLIST.md) | The checklist the agent enforces — P0/P1/P2/P3 | No — documentation only |
| [`docs/Reference Docs/CLAUDE.md`](../../Reference%20Docs/CLAUDE.md) | Agent constitution — 43 rules governing the test suite | No — documentation only |

---

## Trigger Conditions

The workflow fires when a PR targets `main` or `master` and changes any of:

```
tests/**
pages/**
api/**
fixtures/**
utils/**
test-data/**
playwright.config.js
scripts/**
```

App-only PRs (no test-suite files changed) are skipped automatically.

---

## What the Agent Checks

### P0 — PR Description (checked first, before any code review)

The agent reads the PR description and verifies all four required sections are present:

1. **Test cases automated** — list of TC IDs, names, and tags
2. **Test count table** — added / modified / removed per layer (API, E2E, GraphQL)
3. **Local run evidence** — Allure screenshot, HTML report screenshot, or terminal output
4. **Bugs discovered** — explicit section, even if empty

If any P0 item is missing, the agent flags it in the summary. Code review still runs — but the author is immediately informed the description is incomplete.

### P1 — Blocking code violations

- Locators in spec files instead of `pages/`
- Positional CSS selectors or absolute XPath
- `try/catch` in test or page files
- `page.pause()`, `console.log()`, `test.only()` committed
- Hardcoded URLs or credentials
- Inline `request.post(...)` in spec files instead of `api/` modules
- Assertion changed to match wrong app behaviour without a BUG entry
- Missing negative assertions

### P2 — Required before next sprint

- Missing Zod schema validation on happy-path API tests
- Untagged tests (missing `@smoke`, `@sanity`, or `@regression`)
- New bugs not logged in `BUG_REPORT.md`

### P3 — Advisory suggestions

- Code quality, single-responsibility methods, test title clarity

---

## Setup Required

One GitHub secret must be configured before the workflow runs:

```
GitHub repo → Settings → Secrets and variables → Actions → New repository secret
Name:  ANTHROPIC_API_KEY
Value: <your Anthropic API key>
```

`GITHUB_TOKEN` is auto-provided by GitHub Actions — no setup needed.

---

## What a PR Author Sees

**Inline comment example (on a specific diff line):**

```
🔍 Test Architect Review

Issue: Locator defined directly in spec file. All locators must live in pages/ only
(CLAUDE.md Rule 13). This breaks the POM contract and makes the locator unshared
and unmaintainable.

Suggested fix:
// In pages/turbinesPage.page.js — add this getter:
get deleteBtn() {
  return this.page.getByRole('button', { name: 'Delete' });
}

// In spec file — call the page method:
await turbinesPage.deleteBtn.click();
```

**Top-level summary comment example:**

```
⚠️ Test Architect Review — PR #42

The test isolation is solid and the Zod schema coverage is thorough.
Two P1 violations need to be addressed before merge.

Findings:
P1 — Blocking violations: 2
P2 — Required before merge: 1
P3 — Suggestions: 2
Inline comments posted: 3

Verdict: ⚠️ Needs work
Please address the P1 violations before this PR is merged.
```

---

## Model

Agent runs on `claude-opus-4-7` — the most capable model for nuanced code review reasoning.
Cost per PR review: approximately $0.05–$0.20 depending on diff size.
