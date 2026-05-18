#!/usr/bin/env node
/**
 * pr-review-agent.js
 * ------------------
 * Agentic PR reviewer for the TurbineOps Lite test suite.
 *
 * Persona: Senior Test Architect reviewing a junior SDET's PR.
 * Behaviour: Reads the PR diff, applies CLAUDE.md rules and the PR checklist,
 * posts inline comments on specific lines (issue + suggested fix), and posts
 * a structured top-level summary. Does not approve or reject — comments only.
 *
 * Usage (called by GitHub Actions — not run manually):
 *   node scripts/pr-review-agent.js
 *
 * Required environment variables:
 *   ANTHROPIC_API_KEY   — Claude API key (stored as GitHub secret)
 *   GITHUB_TOKEN        — GitHub Actions token (auto-provided)
 *   GITHUB_REPOSITORY   — owner/repo (auto-provided by Actions)
 *   PR_NUMBER           — pull request number (set in workflow)
 *   PR_COMMIT_SHA       — head commit SHA of the PR (set in workflow)
 */

'use strict';

const https = require('https');
const fs    = require('fs');
const path  = require('path');

// ── Config ───────────────────────────────────────────────────────────────────

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const GITHUB_TOKEN      = process.env.GITHUB_TOKEN;
const GITHUB_REPO       = process.env.GITHUB_REPOSITORY;       // "owner/repo"
const PR_NUMBER         = process.env.PR_NUMBER;
const COMMIT_SHA        = process.env.PR_COMMIT_SHA;
const CLAUDE_MODEL      = 'claude-opus-4-7';

if (!ANTHROPIC_API_KEY || !GITHUB_TOKEN || !GITHUB_REPO || !PR_NUMBER || !COMMIT_SHA) {
  console.error('Missing required environment variables. Check workflow configuration.');
  process.exit(1);
}

const [OWNER, REPO] = GITHUB_REPO.split('/');

// ── File readers ──────────────────────────────────────────────────────────────

function readFileIfExists(filePath) {
  const resolved = path.resolve(__dirname, '..', filePath);
  if (fs.existsSync(resolved)) return fs.readFileSync(resolved, 'utf8');
  return `[File not found: ${filePath}]`;
}

// ── HTTP helpers ──────────────────────────────────────────────────────────────

function request(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function githubRequest(method, path, body = null) {
  return request({
    hostname: 'api.github.com',
    path,
    method,
    headers: {
      'Authorization': `Bearer ${GITHUB_TOKEN}`,
      'Accept':        'application/vnd.github+json',
      'User-Agent':    'turbineops-pr-review-agent',
      'Content-Type':  'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  }, body);
}

function claudeRequest(messages, systemPrompt) {
  return request({
    hostname: 'api.anthropic.com',
    path:     '/v1/messages',
    method:   'POST',
    headers: {
      'x-api-key':         ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type':      'application/json',
    },
  }, {
    model:      CLAUDE_MODEL,
    max_tokens: 8096,
    system:     systemPrompt,
    messages,
  });
}

// ── GitHub API calls ──────────────────────────────────────────────────────────

async function getPrDiff() {
  const res = await request({
    hostname: 'api.github.com',
    path:     `/repos/${OWNER}/${REPO}/pulls/${PR_NUMBER}`,
    method:   'GET',
    headers: {
      'Authorization': `Bearer ${GITHUB_TOKEN}`,
      'Accept':        'application/vnd.github.diff',
      'User-Agent':    'turbineops-pr-review-agent',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  return typeof res.body === 'string' ? res.body : JSON.stringify(res.body);
}

async function getPrDetails() {
  const res = await githubRequest('GET', `/repos/${OWNER}/${REPO}/pulls/${PR_NUMBER}`);
  return res.body;
}

async function getPrFiles() {
  const res = await githubRequest('GET', `/repos/${OWNER}/${REPO}/pulls/${PR_NUMBER}/files`);
  return res.body;
}

async function postInlineComment(filePath, line, body) {
  const res = await githubRequest('POST', `/repos/${OWNER}/${REPO}/pulls/${PR_NUMBER}/comments`, {
    body,
    commit_id: COMMIT_SHA,
    path:      filePath,
    line,
    side:      'RIGHT',
  });
  if (res.status !== 201) {
    console.warn(`Failed to post inline comment on ${filePath}:${line} — status ${res.status}`);
    console.warn(JSON.stringify(res.body));
  }
  return res;
}

async function postSummaryComment(body) {
  const res = await githubRequest('POST', `/repos/${OWNER}/${REPO}/issues/${PR_NUMBER}/comments`, { body });
  if (res.status !== 201) {
    console.warn(`Failed to post summary comment — status ${res.status}`);
  }
  return res;
}

// ── Prompt construction ───────────────────────────────────────────────────────

function buildSystemPrompt(claudeMd, checklistMd, projectContextMd) {
  return `You are a Senior Test Architect reviewing a pull request for the TurbineOps Lite test suite.

Your persona:
- You are thorough, precise, and educational in your comments.
- You do not approve or reject PRs — you only add comments and a summary.
- You write comments that explain the issue clearly, cite the relevant rule, and provide a concrete suggested fix for the exact code shown.
- You prioritise correctness over volume — three precise comments are better than ten vague ones.
- You recognise good work and call it out, not just violations.

Your authority comes from three documents provided below:

---
## CLAUDE.md — Agent Constitution (43 rules governing this test suite)
${claudeMd}

---
## PR Review Checklist — P1/P2/P3 priority framework
${checklistMd}

---
## PROJECT_CONTEXT.md — API contracts, business rules, RBAC matrix
${projectContextMd}
---

Your review task:
0. For every Playwright pattern in the diff, check it against official Playwright docs (https://playwright.dev/docs/intro).
   If a more optimised or idiomatic approach exists, post a P3 inline comment citing the specific docs page,
   explaining why the current approach is suboptimal, and showing the exact idiomatic replacement.
   Common patterns to flag: page.waitForSelector() before actions (redundant — actions auto-wait),
   page.click(selector) instead of locator.click(), expect(locator.isVisible()).toBeTruthy() instead of
   expect(locator).toBeVisible(), waitForNavigation() race conditions, nth() positional locators,
   mocking happy-path API calls, creating test data via UI instead of API.
1. First check the PR description for P0 requirements — these must be present before any code review begins:
   - List of test cases automated (ID + name + tag)
   - Test count table (added / modified / removed per layer)
   - Local run evidence (Allure screenshot, HTML report screenshot, or terminal output)
   - Bugs discovered section (even if empty — must be explicit)
2. Read the PR diff carefully.
3. Identify violations of CLAUDE.md rules, checklist items, or incorrect assertions.
4. For each violation, identify the exact file path and line number in the diff.
5. Return a JSON response in the exact format described below — nothing else.

Response format (strict JSON — no markdown, no prose outside the JSON):
{
  "inline_comments": [
    {
      "path": "tests/api/turbines.api.spec.js",
      "line": 42,
      "issue": "One sentence describing what is wrong and which rule it violates.",
      "suggestion": "Concrete code showing the correct approach for this exact case."
    }
  ],
  "summary": {
    "verdict": "needs-work | looks-good",
    "p1_violations": 2,
    "p2_violations": 1,
    "p3_suggestions": 3,
    "highlights": "One sentence on what was done well in this PR.",
    "critical_findings": "One sentence summarising the most important issues. Empty string if none.",
    "overview": "2-3 sentence overall assessment written as a senior SDET to the PR author."
  }
}

Rules for line numbers:
- Use the NEW file line number (right side of the diff) — not the original.
- Only comment on lines that are additions (start with +) or changed lines in the new file.
- Do not comment on deleted lines (start with -).
- If you cannot determine an exact line number, omit that inline comment — do not guess.

Rules for suggestions:
- Show the corrected code, not just a description.
- Keep suggestions scoped to the specific lines you are commenting on.
- If the fix requires reading backend source, say which file and method to check.`;
}

function buildUserMessage(diff, changedFiles, prDescription) {
  const fileList = changedFiles.map(f => `- ${f.filename} (+${f.additions} -${f.deletions})`).join('\n');
  return `## Pull Request #${PR_NUMBER}

### PR Description (check P0 requirements against this):
${prDescription || '_(no description provided)_'}

### Changed files:
${fileList}

### Diff:
\`\`\`diff
${diff.slice(0, 60000)}
\`\`\`

Review the PR description for P0 requirements first, then review the diff against CLAUDE.md rules, the PR checklist, and the project context. Return only the JSON response described in your instructions.`;
}

// ── Comment formatter ─────────────────────────────────────────────────────────

function formatInlineComment(issue, suggestion) {
  return `**🔍 Test Architect Review**

**Issue:** ${issue}

**Suggested fix:**
\`\`\`js
${suggestion}
\`\`\`

---
*Reviewed by the TurbineOps Agentic PR Reviewer · [PR Checklist](docs/Deliverables/PR-Review/PR_REVIEW_CHECKLIST.md) · [CLAUDE.md](docs/Reference%20Docs/CLAUDE.md)*`;
}

function formatSummaryComment(summary, inlineCount) {
  const verdictIcon = summary.verdict === 'looks-good' ? '✅' : '⚠️';
  const verdictLabel = summary.verdict === 'looks-good' ? 'Looks good' : 'Needs work';

  return `## ${verdictIcon} Test Architect Review — PR #${PR_NUMBER}

${summary.overview}

### Findings

| Priority | Count |
|---|---|
| P1 — Blocking violations | ${summary.p1_violations} |
| P2 — Required before merge | ${summary.p2_violations} |
| P3 — Suggestions | ${summary.p3_suggestions} |
| Inline comments posted | ${inlineCount} |

${summary.highlights ? `### ✅ What was done well\n${summary.highlights}\n` : ''}
${summary.critical_findings ? `### ❌ Critical findings\n${summary.critical_findings}\n` : ''}

### Verdict: ${verdictIcon} ${verdictLabel}

${summary.verdict === 'needs-work'
  ? 'Please address the P1 violations before this PR is merged. P2 items should be resolved before the next sprint.'
  : 'No blocking violations found. P2/P3 items are suggestions for improvement.'}

---
*Agentic review by Claude ${CLAUDE_MODEL} · Persona: Senior Test Architect · [How this works](docs/Deliverables/PR-Review/HOW_IT_WORKS.md)*`;
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`Starting PR review agent for PR #${PR_NUMBER} on ${GITHUB_REPO}`);

  // Load constitution and context documents
  const claudeMd         = readFileIfExists('docs/Reference Docs/CLAUDE.md');
  const checklistMd      = readFileIfExists('docs/Deliverables/PR-Review/PR_REVIEW_CHECKLIST.md');
  const projectContextMd = readFileIfExists('docs/Deliverables/PROJECT_CONTEXT.md');

  // Fetch PR diff and file list from GitHub
  console.log('Fetching PR diff and details...');
  const [diff, changedFiles, prDetails] = await Promise.all([getPrDiff(), getPrFiles(), getPrDetails()]);
  const prDescription = prDetails.body || '';

  // Filter to only test-suite files — ignore app source changes
  const relevantFiles = changedFiles.filter(f =>
    f.filename.startsWith('tests/') ||
    f.filename.startsWith('pages/') ||
    f.filename.startsWith('api/') ||
    f.filename.startsWith('fixtures/') ||
    f.filename.startsWith('utils/') ||
    f.filename.startsWith('test-data/') ||
    f.filename === 'playwright.config.js'
  );

  if (relevantFiles.length === 0) {
    console.log('No test-suite files changed in this PR. Skipping review.');
    await postSummaryComment('## ✅ Test Architect Review\n\nNo test suite files changed in this PR. Review skipped.');
    return;
  }

  console.log(`Reviewing ${relevantFiles.length} changed file(s)...`);

  // Call Claude API
  const systemPrompt = buildSystemPrompt(claudeMd, checklistMd, projectContextMd);
  const userMessage  = buildUserMessage(diff, relevantFiles, prDescription);

  console.log('Calling Claude API...');
  const claudeRes = await claudeRequest(
    [{ role: 'user', content: userMessage }],
    systemPrompt
  );

  if (claudeRes.status !== 200) {
    console.error('Claude API error:', claudeRes.status, JSON.stringify(claudeRes.body));
    await postSummaryComment('## ⚠️ Test Architect Review\n\nAgent encountered an error calling the Claude API. Manual review required.');
    process.exit(1);
  }

  // Parse Claude response
  let review;
  try {
    const raw = claudeRes.body.content[0].text.trim();
    // Strip markdown code fences if Claude wrapped the JSON
    const jsonStr = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    review = JSON.parse(jsonStr);
  } catch (err) {
    console.error('Failed to parse Claude response:', err.message);
    console.error('Raw response:', claudeRes.body.content[0].text);
    await postSummaryComment('## ⚠️ Test Architect Review\n\nAgent returned an unparseable response. Manual review required.');
    process.exit(1);
  }

  // Post inline comments
  let postedCount = 0;
  for (const comment of review.inline_comments || []) {
    if (!comment.path || !comment.line || !comment.issue || !comment.suggestion) continue;

    // Only post on files that actually changed in this PR
    const fileChanged = relevantFiles.some(f => f.filename === comment.path);
    if (!fileChanged) continue;

    console.log(`Posting inline comment on ${comment.path}:${comment.line}`);
    await postInlineComment(
      comment.path,
      comment.line,
      formatInlineComment(comment.issue, comment.suggestion)
    );
    postedCount++;

    // Avoid GitHub secondary rate limit — space out comment POSTs
    await new Promise(r => setTimeout(r, 500));
  }

  // Post summary comment
  console.log('Posting summary comment...');
  await postSummaryComment(formatSummaryComment(review.summary, postedCount));

  console.log(`Review complete. ${postedCount} inline comment(s) posted.`);
  console.log(`Verdict: ${review.summary.verdict}`);
  console.log(`P1: ${review.summary.p1_violations} | P2: ${review.summary.p2_violations} | P3: ${review.summary.p3_suggestions}`);
}

main().catch(err => {
  console.error('PR review agent failed:', err);
  process.exit(1);
});
