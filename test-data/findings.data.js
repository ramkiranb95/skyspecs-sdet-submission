// @ts-check
'use strict';

const { CATEGORY } = require('../utils/constants.js');

// Valid finding — safe category, no business rule triggers
const validFinding = {
  category:      CATEGORY.EROSION,
  severity:      2,
  estimatedCost: 3000,
  notes:         'Minor surface wear on blade',
};

// BLADE_DAMAGE + "crack" severity rule — cases that MUST be rejected (400)
// Rule: BLADE_DAMAGE + notes containing "crack" (case-insensitive substring) + severity < 4 → 400
const bladeDamageRejectedCases = [
  { label: 'severity-1-lowercase-crack',  severity: 1, notes: 'crack on leading edge' },
  { label: 'severity-2-lowercase-crack',  severity: 2, notes: 'hairline crack detected' },
  { label: 'severity-3-lowercase-crack',  severity: 3, notes: 'crack at 15m span' },
  { label: 'severity-2-uppercase-Crack',  severity: 2, notes: 'Crack found (uppercase)' },
  { label: 'severity-2-mixed-CRACK',      severity: 2, notes: 'CRACK on blade surface' },
  { label: 'severity-2-substring-micro',  severity: 2, notes: 'micro-crack identified' },
  { label: 'severity-1-long-notes',       severity: 1, notes: 'Surface inspection revealed a crack along the leading edge extending 30cm. ' + 'x'.repeat(500) },
  { label: 'severity-2-whitespace-crack', severity: 2, notes: '   crack   ' },
];

// BLADE_DAMAGE + "crack" — cases that MUST be accepted (201)
const bladeDamageAcceptedCases = [
  { label: 'severity-4-at-threshold',  severity: 4, notes: 'crack on leading edge' },
  { label: 'severity-5-above',         severity: 5, notes: 'crack at blade root' },
  { label: 'no-crack-in-notes',        severity: 1, notes: 'surface erosion, no crack' },
  { label: 'empty-notes',              severity: 1, notes: '' },
  { label: 'null-notes',               severity: 1, notes: undefined },
];

// Other categories with "crack" in notes — must NOT trigger the rule (201)
// STRUCTURAL and ELECTRICAL are not valid enums — replaced with UNKNOWN and BLADE_DAMAGE (no crack note)
const otherCategoryWithCrack = [
  { category: CATEGORY.LIGHTNING,    severity: 1, notes: 'crack near nacelle from lightning' },
  { category: CATEGORY.EROSION,      severity: 1, notes: 'crack-like erosion pattern' },
  { category: CATEGORY.UNKNOWN,      severity: 1, notes: 'micro-crack in tower weld area' },
  { category: CATEGORY.BLADE_DAMAGE, severity: 1, notes: 'surface erosion, no crack present' },
];

// Severity boundary values (for BLADE_DAMAGE without crack — DTO validation)
const severityBoundaries = [
  { label: 'below-min-severity-0',  severity: 0,  expectStatus: 400 },
  { label: 'min-valid-severity-1',  severity: 1,  expectStatus: 201 },
  { label: 'max-valid-severity-5',  severity: 5,  expectStatus: 201 },
  { label: 'above-max-severity-6',  severity: 6,  expectStatus: 400 },
  { label: 'way-above-severity-99', severity: 99, expectStatus: 400 },
];

// Repair plan priority derivation inputs (max severity → expected priority)
const priorityDerivationCases = [
  { label: 'max-severity-0-empty',  severities: [],  expectedPriority: 'LOW'    },
  { label: 'max-severity-1',        severities: [1],  expectedPriority: 'LOW'    },
  { label: 'max-severity-2',        severities: [2],  expectedPriority: 'LOW'    },
  { label: 'max-severity-3',        severities: [3],  expectedPriority: 'MEDIUM' },
  { label: 'max-severity-4',        severities: [4],  expectedPriority: 'MEDIUM' },
  { label: 'max-severity-5',        severities: [5],  expectedPriority: 'HIGH'   },
  { label: 'mixed-max-is-5',        severities: [1, 3, 5], expectedPriority: 'HIGH' },
  { label: 'mixed-max-is-4',        severities: [1, 2, 4], expectedPriority: 'MEDIUM' },
  { label: 'boundary-exact-3',      severities: [3],  expectedPriority: 'MEDIUM' },
  { label: 'boundary-exact-5',      severities: [5],  expectedPriority: 'HIGH'   },
];

// Standard test findings for E2E use — unique notes injected per-test via spread
const e2eFindings = {
  standard:   { category: CATEGORY.EROSION,      severity: 2, estimatedCost: 500  },
  medium:     { category: CATEGORY.EROSION,      severity: 3, estimatedCost: 200  },
  lightning:  { category: CATEGORY.LIGHTNING,    severity: 3, estimatedCost: 300  },
  bladeLow:   { category: CATEGORY.BLADE_DAMAGE, severity: 2, estimatedCost: 100  },
  bladeHigh:  { category: CATEGORY.BLADE_DAMAGE, severity: 4, estimatedCost: 100  },
  highSev:    { category: CATEGORY.EROSION,      severity: 5, estimatedCost: 5000 },
  lowSev:     { category: CATEGORY.EROSION,      severity: 1, estimatedCost: 1000 },
  withCrack:  { category: CATEGORY.BLADE_DAMAGE, severity: 4, estimatedCost: 200, notes: 'crack on surface' },
};

// Exact UI strings rendered by the application (validated against live DOM)
const UI_STRINGS = {
  bladeWarning:     'BLADE_DAMAGE with "crack" in notes requires severity',
  costRequired:     'Estimated cost is required.',
  severityInvalid:  'Severity must be',
};

module.exports = {
  validFinding,
  bladeDamageRejectedCases,
  bladeDamageAcceptedCases,
  otherCategoryWithCrack,
  severityBoundaries,
  priorityDerivationCases,
  e2eFindings,
  UI_STRINGS,
};
