// @ts-check
'use strict';

const validTurbine = () => ({
  name:         `WT-Test-${Date.now()}`,
  manufacturer: 'Vestas',
  mwRating:     3.5,
  lat:          55.6761,
  lng:          12.5683,
});

const invalidTurbines = {
  missingName:         { manufacturer: 'Vestas', mwRating: 3.5, lat: 55.6, lng: 12.5 },
  missingManufacturer: { name: `WT-${Date.now()}`, mwRating: 3.5, lat: 55.6, lng: 12.5 },
  missingMwRating:     { name: `WT-${Date.now()}`, manufacturer: 'Vestas', lat: 55.6, lng: 12.5 },
  emptyBody:           {},
};

// Full turbine with all optional fields populated — used in detail-page field assertions
const fullTurbine = () => ({
  name:         `WT-Full-${Date.now()}`,
  manufacturer: 'Siemens Gamesa',
  mwRating:     4.2,
  lat:          53.4,
  lng:          -2.1,
});

module.exports = { validTurbine, fullTurbine, invalidTurbines };
