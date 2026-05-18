'use strict';

/**
 * UX data: canonical terms, nav labels, button copy, and heading copy
 * used across text-consistency and accessibility assertions.
 *
 * Rules:
 *  - navLabels: exactly what each nav link must read (exact match)
 *  - pageHeadings: each route's expected <h1> or primary heading text (substring match)
 *  - forbiddenTerms: strings that must NEVER appear in any rendered page
 *  - canonicalButtonLabels: the exact label for each action button
 *  - dataSourceLabels: badge text that must be consistent between list and detail
 *  - priorityLabels: badge text that must be consistent between list and detail
 */

const NAV_LABELS = ['Turbines', 'Inspections', 'Repair Plans', 'Admin'];

const PAGE_HEADINGS = {
  '/turbines':      'Turbines',
  '/inspections':   'Inspections',
  '/repair-plans':  'Repair Plans',
  '/admin':         'Admin',
};

// These strings must never appear in any rendered UI — they indicate
// a template variable leak, unhandled null, or debug output left in prod.
const FORBIDDEN_TERMS = [
  'undefined',
  'null',
  'NaN',
  'TODO',
  'FIXME',
  '[object Object]',
  '{{',         // template literal leak
  'Error:',     // raw JS error in DOM
  'console.',   // debug output
];

// Canonical copy for primary action buttons — used in at least one page.
// Key = semantic name, value = exact button label the UI must use.
const CANONICAL_BUTTON_LABELS = {
  addTurbine:       'Add Turbine',
  saveTurbine:      'Save',
  deleteTurbine:    'Delete',
  cancelModal:      'Cancel',
  createInspection: '+ New Inspection',
  addFinding:       '+ Add Finding',
  generatePlan:     'Generate Plan',
  regeneratePlan:   'Regenerate Plan',
};

// Badge text used for dataSource — must be exactly these strings
const DATA_SOURCE_LABELS = ['DRONE', 'MANUAL'];

// Priority badge text — must be exactly these strings
const PRIORITY_LABELS = ['HIGH', 'MEDIUM', 'LOW'];

// Pages that must have a visible <title> and not be blank
const TITLED_ROUTES = ['/turbines', '/inspections', '/repair-plans', '/admin', '/login'];

module.exports = {
  NAV_LABELS,
  PAGE_HEADINGS,
  FORBIDDEN_TERMS,
  CANONICAL_BUTTON_LABELS,
  DATA_SOURCE_LABELS,
  PRIORITY_LABELS,
  TITLED_ROUTES,
};
