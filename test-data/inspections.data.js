// @ts-check
'use strict';

const validInspection = (turbineId, dateOffset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - dateOffset);
  return {
    turbineId,
    date:          d.toISOString().split('T')[0],
    inspectorName: 'Test Inspector',
    dataSource:    'DRONE',
    rawPackageUrl: 'https://storage.example.com/scan.zip',
  };
};

const invalidInspections = {
  missingTurbineId: (date) => ({ date, inspectorName: 'Test', dataSource: 'DRONE' }),
  missingDate:      (turbineId) => ({ turbineId, inspectorName: 'Test', dataSource: 'DRONE' }),
  emptyBody:        {},
};

// Timezone edge case — ISO string with offset (overlap detection risk)
const timezoneEdgeCase = (turbineId, date) => ({
  turbineId,
  date:          `${date}T23:00:00+05:30`,
  inspectorName: 'Tz Inspector',
  dataSource:    'MANUAL',
});

// Manual data source variant (default in validInspection is DRONE)
const manualInspection = (turbineId, dateOffset = 1) => {
  const d = new Date();
  d.setDate(d.getDate() - dateOffset);
  return {
    turbineId,
    date:          d.toISOString().split('T')[0],
    inspectorName: 'Test Inspector',
    dataSource:    'MANUAL',
  };
};

// Conflict date — fixed past date used across duplicate-detection tests
const CONFLICT_DATE = '2026-05-01';

// Future date — used for business-rule absence tests (no future-date enforcement)
const FUTURE_DATE = '2099-12-31';

module.exports = { validInspection, manualInspection, invalidInspections, timezoneEdgeCase, CONFLICT_DATE, FUTURE_DATE };
