# Senior SDET Case Study — Agentic Testing & Playwright Automation

## Overview

You are provided with:
- An existing full-stack codebase
- A product requirement document (PDF)
- Seed data and environment setup instructions

Your task is to evaluate the application as a Senior SDET and design a modern automated testing strategy around it.

The expectation is NOT only to automate happy paths, but to:
- Understand the product and architecture
- Identify risk areas
- Design meaningful test coverage
- Implement robust Playwright automation
- Demonstrate modern AI/agentic testing workflows

---

# Time Expectation

Expected effort: **48–72 hours**

We are evaluating:
- depth of thinking
- completeness
- product understanding
- testing maturity
- automation quality
- debugging and exploratory skills

---

# Inputs Provided

## 1. Existing Codebase

The repository includes:
- Frontend application
- Backend APIs
- Authentication & RBAC
- Database models
- GraphQL endpoints
- Realtime/event flows
- Docker setup
- Seed scripts

---

## 2. Product Requirement PDF

The PDF contains:
- Functional requirements
- Business rules
- Expected workflows
- Acceptance criteria
- API expectations
- Product constraints

Candidates are expected to use the PDF as the source of truth.

---

## 3. Environment Setup

The repository includes:
- docker-compose
- .env.example
- Seed users
- Example credentials

---

# Your Deliverables

## Part 1 — Test Strategy

Create a document explaining your testing approach.

Include:
- Testing pyramid
- Unit vs integration vs E2E strategy
- Risk-based prioritization
- Functional vs non-functional coverage
- Reliability and edge-case considerations

Deliverable:
TEST_STRATEGY.md

---

## Part 2 — Test Case Design

Create detailed test cases covering:
- Authentication
- RBAC / permission handling
- CRUD flows
- Repair plan generation
- Data consistency
- Invalid inputs
- Unauthorized access
- REST APIs
- GraphQL flows
- Realtime/SSE flows

Deliverable:
TEST_CASES.md

---

## Part 3 — Playwright Automation

Build Playwright automation for critical workflows.

Minimum expectations:
- Login flow
- CRUD flows
- Repair plan generation
- Role-based access validation
- API validation
- Realtime/SSE validation (if applicable)

Your implementation should demonstrate:
- Good selectors
- Stable synchronization/waits
- Reusable utilities
- Proper assertions
- Failure debugging support
- Maintainable structure

Recommended:
- traces/screenshots/videos on failures
- fixtures
- API mocking where useful

Deliverable:
tests/

---

## Part 4 — Agentic Testing Workflow

We strongly encourage candidates to leverage AI/agentic workflows responsibly.

Examples:
- Using AI to derive edge cases
- Generating exploratory test ideas
- Improving Playwright coverage
- Debugging flaky tests
- Assisting with selectors or assertions

Document:
- tools used
- prompts/workflows
- where AI helped
- where human reasoning was necessary

Deliverable:
AGENTIC_WORKFLOW.md

---

## Part 5 — Bug Discovery

Identify defects, risks, or implementation gaps in the application.

Examples:
- Functional bugs
- Missing validations
- RBAC flaws
- Data consistency issues
- Race conditions
- Realtime inconsistencies
- Performance concerns
- UX reliability issues

Deliverable:
BUG_REPORT.md

---

# Suggested Folder Structure

/
  TEST_STRATEGY.md
  TEST_CASES.md
  AGENTIC_WORKFLOW.md
  BUG_REPORT.md

  tests/
    e2e/
    api/
    graphql/

---

# Evaluation Criteria

| Area | Weight |
|---|---|
| Test strategy depth | 20 |
| Coverage completeness | 20 |
| Playwright quality | 20 |
| Bug discovery ability | 15 |
| Product thinking | 10 |
| Agentic testing maturity | 10 |
| Documentation & clarity | 5 |

---

# What We Value

Strong candidates typically:
- Think beyond happy paths
- Understand product workflows deeply
- Build maintainable automation
- Detect hidden defects
- Reason about reliability
- Demonstrate ownership
- Use AI thoughtfully rather than blindly

---

# Important Notes

- You are free to use AI tools, copilots, or agentic workflows.
- Please clearly document your approach.
- Focus on clarity, correctness, and maintainability over sheer volume.
- We value thoughtful engineering decisions more than exhaustive automation quantity.

Good luck!
