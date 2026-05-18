# Test reports

## Demo Allure report (submission)

Static HTML generated from a full `npm run test:all` run.

**Open locally:**

```bash
npm run allure:open
# or
npx allure open docs/Deliverables/reports/allure-report
```

**Regenerate** (app must be running; see root `README.md`):

```bash
npm run test:all
npm run allure:generate
```

Raw results land in `allure-results/` (gitignored). Only this folder is committed for reviewers.
