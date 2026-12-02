// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Default manifest bootstrap — Michigan/East Lansing deployment pack.
 *
 * Other localities extend at runtime via registerKnownLocation, registerEndpoint,
 * and registerSourceManifest without modifying this file.
 */

import {
  endpointKey,
  registerEndpointIfAbsent,
  registerKnownLocation,
  registerSourceManifest,
  applyMapViewDefaultsIfUnset,
  setManifestDefaultsInitializer,
  type CoverageBounds,
} from './manifest.js';

/** Approximate Michigan state bounds for regional sources. */
export const MICHIGAN_COVERAGE: CoverageBounds = {
  south: 41.5,
  west: -90.5,
  north: 48.5,
  east: -82.0,
};

/** East Lansing / Lansing metro for city-specific sources. */
export const LANSING_METRO_COVERAGE: CoverageBounds = {
  south: 42.6,
  west: -84.7,
  north: 42.8,
  east: -84.3,
};

export function registerDefaultManifests(): void {
  // ── External service endpoints ───────────────────
  registerEndpointIfAbsent(endpointKey('overpass'), 'https://overpass-api.de/api/interpreter');
  registerEndpointIfAbsent(endpointKey('nominatim'), 'https://nominatim.openstreetmap.org/search');
  registerEndpointIfAbsent(endpointKey('epqs'), 'https://epqs.nationalmap.gov/v1/json');
  registerEndpointIfAbsent(
    endpointKey('nfhl'),
    'https://hazards.fema.gov/gis/nfhl/rest/services/public/NFHL/MapServer',
  );
  registerEndpointIfAbsent(endpointKey('nrcs-wms'), 'https://sdmdataaccess.sc.egov.usda.gov/Spatial/SDM.wms');
  registerEndpointIfAbsent(
    endpointKey('mi-framework'),
    'https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/michigan_geographic_framework/MapServer',
  );
  registerEndpointIfAbsent(
    endpointKey('mi-hydro'),
    'https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer',
  );
  registerEndpointIfAbsent(
    endpointKey('mi-pfas'),
    'https://services1.arcgis.com/FNjlrOFR0aGJ71Tg/arcgis/rest/services/Michigan_PFAS_Sites_and_Areas_of_Interest_PUBLIC_view/FeatureServer',
  );
  registerEndpointIfAbsent(endpointKey('mi-gisp'), 'https://gisp.mcgi.state.mi.us/arcgis/rest/services');
  registerEndpointIfAbsent(
    endpointKey('zoning'),
    'https://gis2.cityofeastlansing.com/arcgis/rest/services/ZoningDistricts/FeatureServer/0',
  );
  registerEndpointIfAbsent(
    endpointKey('basemap-satellite'),
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  );
  registerEndpointIfAbsent(
    endpointKey('basemap-satellite-hd'),
    'https://clarity.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  );
  registerEndpointIfAbsent(endpointKey('basemap-street'), 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png');
  registerEndpointIfAbsent(
    endpointKey('basemap-labels'),
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
  );
  registerEndpointIfAbsent(
    endpointKey('open-meteo'),
    'https://api.open-meteo.com/v1/forecast',
  );
  registerEndpointIfAbsent(
    endpointKey('parcels-tiles'),
    'https://tiles.arcgis.com/tiles/KzeiCaQsMoeCfoCq/arcgis/rest/services/Regrid_Nationwide_Parcel_Boundaries_v1/MapServer/tile/{z}/{y}/{x}',
  );

  // ── Map defaults — Southgate×Samantha reality seed (overridable at runtime) ──
  applyMapViewDefaultsIfUnset({
    center: [42.68856, -84.54335],
    zoom: 20,
  });

  // ── Source capability manifests ──────────────────
  const autoEnable = ['discovery:auto-enable'] as const;
  const utilityConflict = ['intelligence:utility-conflict'] as const;

  registerSourceManifest({
    id: 'osm-buildings',
    capabilities: [...autoEnable],
    endpointKeys: [endpointKey('overpass')],
  });
  registerSourceManifest({
    id: 'osm-power',
    capabilities: [...autoEnable, ...utilityConflict],
    endpointKeys: [endpointKey('overpass')],
  });
  registerSourceManifest({
    id: 'osm-pipelines',
    capabilities: [...utilityConflict],
    endpointKeys: [endpointKey('overpass')],
  });
  registerSourceManifest({
    id: 'osm-fences',
    capabilities: [...autoEnable],
    endpointKeys: [endpointKey('overpass')],
  });
  registerSourceManifest({
    id: 'osm-water',
    capabilities: [...utilityConflict],
    endpointKeys: [endpointKey('overpass')],
  });
  registerSourceManifest({
    id: 'osm-manholes',
    capabilities: [...autoEnable, ...utilityConflict],
    endpointKeys: [endpointKey('overpass')],
  });
  registerSourceManifest({
    id: 'osm-hydrants',
    capabilities: [...autoEnable, ...utilityConflict],
    endpointKeys: [endpointKey('overpass')],
  });
  registerSourceManifest({
    id: 'osm-poles',
    capabilities: [...autoEnable, ...utilityConflict],
    endpointKeys: [endpointKey('overpass')],
  });
  registerSourceManifest({
    id: 'parcels',
    capabilities: [...autoEnable],
    endpointKeys: [endpointKey('parcels-tiles')],
  });
  registerSourceManifest({
    id: 'fema-flood',
    capabilities: [],
    endpointKeys: [endpointKey('nfhl')],
  });
  registerSourceManifest({
    id: 'lansing-zoning',
    capabilities: [],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [endpointKey('zoning')],
  });
  registerSourceManifest({
    id: 'usgs-elevation',
    capabilities: [],
    endpointKeys: [endpointKey('epqs')],
  });
  registerSourceManifest({
    id: 'nrcs-soils',
    capabilities: [],
    endpointKeys: [endpointKey('nrcs-wms')],
  });
  registerSourceManifest({
    id: 'mi-roads',
    capabilities: [],
    coverage: MICHIGAN_COVERAGE,
    endpointKeys: [endpointKey('mi-framework')],
  });
  registerSourceManifest({
    id: 'mi-counties',
    capabilities: [...autoEnable],
    coverage: MICHIGAN_COVERAGE,
    endpointKeys: [endpointKey('mi-framework')],
  });
  registerSourceManifest({
    id: 'mi-rail',
    capabilities: [...autoEnable],
    coverage: MICHIGAN_COVERAGE,
    endpointKeys: [endpointKey('mi-framework')],
  });
  registerSourceManifest({
    id: 'mi-schools',
    capabilities: [...autoEnable],
    coverage: MICHIGAN_COVERAGE,
    endpointKeys: [endpointKey('mi-framework')],
  });
  registerSourceManifest({
    id: 'mi-hydro-lines',
    capabilities: [...autoEnable],
    coverage: MICHIGAN_COVERAGE,
    endpointKeys: [endpointKey('mi-hydro')],
  });
  registerSourceManifest({
    id: 'mi-pfas',
    capabilities: [...autoEnable],
    coverage: MICHIGAN_COVERAGE,
    endpointKeys: [endpointKey('mi-pfas')],
  });
  registerSourceManifest({
    id: 'cata-stops',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [endpointKey('overpass')],
  });
  registerSourceManifest({
    id: 'mi-cad',
    capabilities: [...autoEnable],
    coverage: MICHIGAN_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'us-national-parks',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'mi-state-parks',
    capabilities: [...autoEnable],
    coverage: MICHIGAN_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'lansing-city-parks',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'depth-height',
    capabilities: [...autoEnable],
    endpointKeys: [endpointKey('epqs')],
  });
  registerSourceManifest({
    id: 'water-flow',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'body-knn',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'admin-nations',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'admin-us-states',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'admin-us-counties',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'admin-zip-codes',
    capabilities: [...autoEnable],
    coverage: MICHIGAN_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'osint-tri',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'house-beacon-rays',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'lansing-privacy-triad',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'house-inner-tri',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'lan-wire-radio',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'brain-triad-lan',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'live-signal-tri',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'lan1-mountains',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'mercator-cad',
    capabilities: [...autoEnable],
    coverage: LANSING_METRO_COVERAGE,
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'kenshi-atlas',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'unesco-heritage',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });
  registerSourceManifest({
    id: 'world-cad',
    capabilities: [...autoEnable],
    endpointKeys: [],
  });

  // ── Known locations (tutorial + E2E harness) ─────
  registerKnownLocation({
    id: 'msu-campus',
    name: 'MSU Campus',
    center: [42.7249, -84.4815],
    zoom: 17,
    description: 'Michigan State University — buildings, parcels, power infrastructure',
    expectedSources: ['osm-buildings', 'osm-power', 'parcels', 'osm-fences'],
  });
  registerKnownLocation({
    id: 'el-downtown',
    name: 'Downtown East Lansing',
    center: [42.7369, -84.4838],
    zoom: 18,
    description: 'East Lansing downtown — zoning, parcels, dense OSM coverage',
    expectedSources: ['osm-buildings', 'parcels', 'lansing-zoning'],
  });
  registerKnownLocation({
    id: 'red-cedar',
    name: 'Red Cedar River',
    center: [42.7271, -84.4747],
    zoom: 17,
    description: 'Red Cedar floodplain — FEMA flood zones, water features, terrain',
    expectedSources: ['fema-flood', 'osm-water', 'usgs-elevation'],
  });
  registerKnownLocation({
    id: 'meridian-twp',
    name: 'Meridian Township',
    center: [42.712, -84.423],
    zoom: 17,
    description: 'Suburban residential — parcels, soils, road network',
    expectedSources: ['parcels', 'nrcs-soils', 'mi-roads'],
  });
  registerKnownLocation({
    id: 'haslett-farms',
    name: 'Haslett Agriculture',
    center: [42.748, -84.396],
    zoom: 16,
    description: 'Agricultural area — soil types, terrain contours, large parcels',
    expectedSources: ['nrcs-soils', 'usgs-elevation', 'parcels'],
  });
  registerKnownLocation({
    id: 'john-bean-building',
    name: 'John Bean Building (Lansing Scuffle)',
    center: [42.7184, -84.544],
    zoom: 17,
    description: '1305 S Cedar St — 464K SF industrial, solarpunk sovereign campus target',
    expectedSources: ['osm-buildings', 'parcels', 'mi-roads'],
  });

  registerKnownLocation({
    id: 'us-national-parks',
    name: 'US National Parks — Nationwide',
    center: [39.8, -98.5],
    zoom: 4,
    description:
      'All US National Parks (OSINT centroids) — Yellowstone to Isle Royale to Hawaiʻi. ' +
      'Parks CAD layer · BR@4422 remains control.',
    expectedSources: ['us-national-parks', 'mi-cad'],
  });
  registerKnownLocation({
    id: 'depth-height',
    name: 'Depth · Height — Canyon Peak Cave',
    center: [36.5, -108.5],
    zoom: 5,
    description:
      'DEPTH+HEIGHT CAD — Grand Canyon · Bryce · Smokies · Rockies · Sandia · Carlsbad. ' +
      'USGS EPQS rim/peak ASL vs river/valley/cavern relief.',
    expectedSources: ['depth-height', 'us-national-parks'],
  });
  registerKnownLocation({
    id: 'grand-canyon',
    name: 'Grand Canyon — Depth+Height',
    center: [36.1, -112.1],
    zoom: 11,
    description: 'Grand Canyon — South/North Rim HEIGHT vs Colorado River DEPTH (EPQS relief).',
    expectedSources: ['depth-height', 'us-national-parks', 'usgs-elevation'],
  });
  registerKnownLocation({
    id: 'bryce-canyon',
    name: 'Bryce Canyon — Depth+Height',
    center: [37.62, -112.16],
    zoom: 13,
    description: 'Bryce Canyon — plateau rim HEIGHT vs amphitheater floor DEPTH.',
    expectedSources: ['depth-height', 'us-national-parks'],
  });
  registerKnownLocation({
    id: 'great-smoky',
    name: 'Great Smoky Mountains — Height',
    center: [35.56, -83.50],
    zoom: 11,
    description: 'Great Smokies — Clingmans Dome HEIGHT vs valley relief.',
    expectedSources: ['depth-height', 'us-national-parks'],
  });
  registerKnownLocation({
    id: 'rocky-mountain',
    name: 'Rocky Mountain — Height',
    center: [40.35, -105.65],
    zoom: 11,
    description: 'Rocky Mountain — Longs Peak / Trail Ridge HEIGHT vs Estes valley.',
    expectedSources: ['depth-height', 'us-national-parks'],
  });
  registerKnownLocation({
    id: 'sandia-mountains',
    name: 'Sandia Mountains — Height',
    center: [35.21, -106.45],
    zoom: 11,
    description: 'Sandia Crest HEIGHT vs Albuquerque foothills face relief.',
    expectedSources: ['depth-height'],
  });
  registerKnownLocation({
    id: 'carlsbad-caverns',
    name: 'Carlsbad Caverns — Depth',
    center: [32.175, -104.444],
    zoom: 13,
    description: 'Carlsbad — surface HEIGHT + cavern DEPTH (~750 ft to Big Room).',
    expectedSources: ['depth-height', 'us-national-parks'],
  });
  registerKnownLocation({
    id: 'water-flow',
    name: 'Water Flow — Lakes · Divide · Seas',
    center: [40.0, -95.0],
    zoom: 3,
    description:
      'WATER FLOW CAD — Great Lakes · Mississippi · Continental Divide · ' +
      'Colorado canyon→ocean · Seven Seas.',
    expectedSources: ['water-flow', 'depth-height'],
  });
  registerKnownLocation({
    id: 'great-lakes',
    name: 'Great Lakes — Water Flow',
    center: [45.0, -84.0],
    zoom: 5,
    description: 'All five Great Lakes → Niagara → St. Lawrence → Atlantic.',
    expectedSources: ['water-flow'],
  });
  registerKnownLocation({
    id: 'mississippi-river',
    name: 'Mississippi — Headwaters to Gulf',
    center: [37.0, -91.0],
    zoom: 5,
    description: 'Mississippi + Missouri + Ohio → Gulf of Mexico.',
    expectedSources: ['water-flow'],
  });
  registerKnownLocation({
    id: 'continental-divide',
    name: 'Continental Divide',
    center: [42.0, -110.0],
    zoom: 4,
    description: 'HEIGHT ridge — rain east→Atlantic/Gulf · rain west→Pacific.',
    expectedSources: ['water-flow', 'depth-height'],
  });
  registerKnownLocation({
    id: 'colorado-canyon-ocean',
    name: 'Colorado — Canyon → Ocean',
    center: [36.5, -112.0],
    zoom: 5,
    description: 'Rockies HEIGHT → Grand Canyon DEPTH → Gulf of California / Pacific.',
    expectedSources: ['water-flow', 'depth-height', 'us-national-parks'],
  });
  registerKnownLocation({
    id: 'seven-seas',
    name: 'Seven Seas',
    center: [10.0, -20.0],
    zoom: 2,
    description:
      'Arctic · North/South Atlantic · North/South Pacific · Indian · Southern — world ocean.',
    expectedSources: ['water-flow'],
  });
  registerKnownLocation({
    id: 'body-knn',
    name: 'Body KNN 3D — Distance · Type',
    center: [39.5, -98.0],
    zoom: 4,
    description:
      'Full 3D body grid — parks · rivers · mountains · canyons · divide · lakes · seas. ' +
      'Neighbors by distance (k=5) OR type affinity (park↔river↔mountain…).',
    expectedSources: ['body-knn', 'water-flow', 'depth-height', 'us-national-parks'],
  });
  registerKnownLocation({
    id: 'admin-boundaries',
    name: 'Artificial Boundaries — Nations·States·Counties·ZIP',
    center: [39.8, -98.5],
    zoom: 4,
    description:
      'ARTIFICIAL BOUNDARIES — world nations · US states · US counties · MI/metro ZIP centroids.',
    expectedSources: [
      'admin-nations',
      'admin-us-states',
      'admin-us-counties',
      'admin-zip-codes',
    ],
  });
  registerKnownLocation({
    id: 'admin-nations',
    name: 'Nations — World',
    center: [20.0, 0.0],
    zoom: 2,
    description: 'World nations — Natural Earth 110m artificial borders.',
    expectedSources: ['admin-nations'],
  });
  registerKnownLocation({
    id: 'admin-us-states',
    name: 'US States',
    center: [39.8, -98.5],
    zoom: 4,
    description: 'Fifty states + DC/PR — artificial state boundaries.',
    expectedSources: ['admin-us-states', 'admin-nations'],
  });
  registerKnownLocation({
    id: 'admin-us-counties',
    name: 'US Counties',
    center: [44.3, -85.5],
    zoom: 6,
    description: 'US counties (Census FIPS) — zoom Michigan for county mesh.',
    expectedSources: ['admin-us-counties', 'admin-us-states', 'mi-counties'],
  });
  registerKnownLocation({
    id: 'admin-zip-codes',
    name: 'ZIP Codes — MI · Metro',
    center: [42.73, -84.55],
    zoom: 9,
    description: 'Michigan ZCTA centroids + curated metro ZIP markers (Lansing/MSU…).',
    expectedSources: ['admin-zip-codes', 'admin-us-counties'],
  });
  registerKnownLocation({
    id: 'osint-tri',
    name: 'OSINT Tri Beacons — Floating Mesh',
    center: [39.5, -98.0],
    zoom: 4,
    description:
      'Floating public triangulation beacons — metro·hydro·park·relief·far·ancient. ' +
      'No house seed. Cross-anchored mesh. Houses link via private rays.',
    expectedSources: ['osint-tri', 'water-flow', 'depth-height'],
  });
  registerKnownLocation({
    id: 'lansing-privacy-triad',
    name: 'Lansing Privacy Triad · Kendon·Hawk·MSU',
    center: [42.695, -84.517],
    zoom: 12,
    description:
      'PUBLIC privacy firewall — Kendon Park · Hawk Island · MSU. World CAD attaches HERE. Houses never on this plate.',
    expectedSources: ['lansing-privacy-triad', 'osint-tri', 'lansing-city-parks'],
  });
  registerKnownLocation({
    id: 'house-inner-privacy',
    name: 'Houses Inner Tri · wire·radio·land (private)',
    center: [42.6886, -84.5433],
    zoom: 18,
    description:
      'PRIVATE — houses cross-triangle over wire · radio · land, then exit ONLY through Kendon·Hawk·MSU. Tether cut from world.',
    expectedSources: ['house-inner-tri', 'house-beacon-rays', 'lansing-privacy-triad'],
  });
  registerKnownLocation({
    id: 'lan-wire-radio',
    name: 'LAN1↔LAN2 Wire·Radio CAD (private)',
    center: [42.6886, -84.5433],
    zoom: 19,
    description:
      'PRIVATE — RADIO straight ~50 ft · WIRE meander ~80 m fiber. Track·count·time every line. OSINT self-anchored via triad.',
    expectedSources: ['lan-wire-radio', 'house-inner-tri', 'lansing-privacy-triad'],
  });
  registerKnownLocation({
    id: 'mercator-cad',
    name: 'Mercator Gates · KenshiReborn ORC',
    center: [42.6886, -84.5433],
    zoom: 17,
    description:
      'Network as world — Mercator gates from KenshiReborn Wave 245. Crosswalk with footPrint CAD + HUD kenshi-reborn.',
    expectedSources: ['mercator-cad', 'lansing-privacy-triad', 'lan-wire-radio'],
  });
  registerKnownLocation({
    id: 'kenshi-atlas',
    name: 'Kenshi Atlas · symbolic cities',
    center: [28.0, -20.0],
    zoom: 4,
    description:
      'Kenshi city/faction labels on a symbolic ocean pad — not real Earth. ORC digest ingested alongside.',
    expectedSources: ['kenshi-atlas'],
  });
  registerKnownLocation({
    id: 'house-beacon-link',
    name: 'House → Privacy Triad (private)',
    center: [42.6886, -84.5433],
    zoom: 13,
    description:
      'PRIVATE house→Kendon·Hawk·MSU rays only. Direct world links CUT. Local only — not published UP.',
    expectedSources: ['house-beacon-rays', 'lansing-privacy-triad', 'osint-tri'],
  });
  registerKnownLocation({
    id: 'unesco-heritage',
    name: 'UNESCO World Heritage — Height+Depth',
    center: [20.0, 10.0],
    zoom: 2,
    description:
      'ALL UNESCO World Heritage (1247) — Cultural·Natural·Mixed with full elevation HEIGHT/DEPTH. Folded into the BODY.',
    expectedSources: ['unesco-heritage', 'body-knn', 'osint-tri'],
  });
  registerKnownLocation({
    id: 'world-cad',
    name: 'WORLD CAD — All Continents & Countries',
    center: [10.0, 15.0],
    zoom: 2,
    description:
      'WORLD CAD — 7 continents · 177 countries triangulated via parks·mountains·caves·lakes·buildings. OSINT eat-all.',
    expectedSources: ['world-cad', 'admin-nations', 'unesco-heritage'],
  });
  registerKnownLocation({
    id: 'world-south-america',
    name: 'South America — World CAD',
    center: [-60.0, -15.0],
    zoom: 3,
    description: 'South America — countries · parks · mountains · caves · lakes.',
    expectedSources: ['world-cad', 'unesco-heritage'],
  });
  registerKnownLocation({
    id: 'world-africa',
    name: 'Africa — World CAD',
    center: [20.0, 5.0],
    zoom: 3,
    description: 'Africa — countries · parks · mountains · caves · lakes.',
    expectedSources: ['world-cad', 'unesco-heritage'],
  });
  registerKnownLocation({
    id: 'world-australia',
    name: 'Australia / Oceania — World CAD',
    center: [134.0, -25.0],
    zoom: 3,
    description: 'Australia & Oceania — countries · parks · Uluru · Barrier Reef · caves.',
    expectedSources: ['world-cad', 'unesco-heritage'],
  });
  registerKnownLocation({
    id: 'world-india',
    name: 'India — World CAD',
    center: [78.9, 22.5],
    zoom: 4,
    description: 'India — parks · mountains · heritage · lakes.',
    expectedSources: ['world-cad', 'unesco-heritage', 'admin-nations'],
  });
  registerKnownLocation({
    id: 'world-china',
    name: 'China — World CAD',
    center: [104.0, 35.0],
    zoom: 3,
    description: 'China — parks · mountains · heritage · lakes.',
    expectedSources: ['world-cad', 'unesco-heritage', 'admin-nations'],
  });
  registerKnownLocation({
    id: 'mi-state-parks',
    name: 'Michigan State Parks',
    center: [44.3, -85.5],
    zoom: 7,
    description:
      'Michigan State Parks + Recreation Areas — DNR OSINT plate across LP and UP.',
    expectedSources: ['mi-state-parks', 'mi-counties', 'mi-cad'],
  });

  // ── Michigan CAD scale — Lansing · MSU · LP · UP ──
  registerKnownLocation({
    id: 'lansing-metro',
    name: 'Lansing Metro — Capital CAD',
    center: [42.72, -84.53],
    zoom: 12,
    description:
      'Lansing + East Lansing metro — Capitol, Red Cedar, city parks, CATA, zoning, PFAS. ' +
      'OSINT pours in; BR@4422 remains control.',
    expectedSources: ['lansing-city-parks', 'mi-cad', 'mi-counties', 'mi-pfas', 'lansing-zoning', 'cata-stops'],
  });
  registerKnownLocation({
    id: 'msu-wide',
    name: 'MSU Campus — Wide CAD',
    center: [42.7249, -84.4815],
    zoom: 14,
    description:
      'Michigan State University wide plate — OSM campus ingest + parcels + power. ' +
      'Spartan Stadium · Red Cedar · East Lansing edge.',
    expectedSources: ['mi-cad', 'osm-buildings', 'osm-power', 'parcels', 'mi-roads'],
  });
  registerKnownLocation({
    id: 'lower-peninsula',
    name: 'Lower Peninsula — Statewide CAD',
    center: [43.5, -84.55],
    zoom: 7,
    description:
      'Lower Peninsula organism view — counties, PFAS, hydro, rail, CAD spine from 4422. ' +
      'Live MI Geographic Framework + EGLE OSINT.',
    expectedSources: ['mi-cad', 'mi-counties', 'mi-pfas', 'mi-rail', 'mi-lakes'],
  });
  registerKnownLocation({
    id: 'upper-peninsula',
    name: 'Upper Peninsula — Superior CAD',
    center: [46.5, -87.5],
    zoom: 7,
    description:
      'Upper Peninsula — Marquette, Houghton/MTU, Pictured Rocks, Isle Royale, Soo. ' +
      'Watering Hole + Lake Superior CAD.',
    expectedSources: ['mi-cad', 'mi-counties', 'mi-pfas', 'mi-lakes', 'osm-water'],
  });
  registerKnownLocation({
    id: 'detroit',
    name: 'Detroit — Metro Anchor',
    center: [42.3314, -83.0458],
    zoom: 12,
    description:
      'Detroit metro — Wayne State, Campus Martius, Belle Isle, riverfront. ' +
      'Tour stop 1 · southeast LP CAD hinge.',
    expectedSources: ['mi-cad', 'mi-counties', 'mi-roads', 'osm-buildings', 'mi-pfas'],
  });
  registerKnownLocation({
    id: 'flint',
    name: 'Flint — Genesee CAD',
    center: [43.0125, -83.6875],
    zoom: 12,
    description:
      'Flint — Kettering · UM-Flint · tour stop Detroit→Lansing. ' +
      'Genesee County CAD on the organism spine.',
    expectedSources: ['mi-cad', 'mi-counties', 'mi-roads', 'osm-buildings', 'mi-pfas'],
  });
  registerKnownLocation({
    id: 'mackinaw-city',
    name: 'Mackinaw City — Straits Gate',
    center: [45.8686, -84.9553],
    zoom: 12,
    description:
      'Mackinaw City — tip of Lower Peninsula before the Bridge. ' +
      'Tour stop · LP gate toward the Soo.',
    expectedSources: ['mi-cad', 'mi-counties', 'mi-roads', 'osm-water'],
  });
  registerKnownLocation({
    id: 'sault-ste-marie',
    name: 'Sault Ste. Marie — Soo Locks',
    center: [46.4953, -84.3456],
    zoom: 12,
    description:
      'Sault Ste. Marie — Soo Locks · International Bridge · UP east gate. ' +
      'Tour end · Superior shipping hinge.',
    expectedSources: ['mi-cad', 'mi-counties', 'mi-lakes', 'osm-water', 'osm-buildings'],
  });
  registerKnownLocation({
    id: 'marquette',
    name: 'Marquette — UP Heart',
    center: [46.5436, -87.3954],
    zoom: 12,
    description: 'Marquette + NMU — Upper Peninsula heart city on Superior.',
    expectedSources: ['mi-cad', 'mi-counties', 'osm-buildings', 'mi-lakes'],
  });
  registerKnownLocation({
    id: 'mackinac',
    name: 'Mackinac Bridge — LP↔UP Hinge',
    center: [45.8178, -84.7267],
    zoom: 11,
    description: 'Mackinac Bridge — Lower↔Upper Peninsula hinge on the organism spine.',
    expectedSources: ['mi-cad', 'mi-counties', 'mi-roads', 'osm-water'],
  });

  // ── The Watering Hole — Lake Superior, Upper Peninsula ──
  registerKnownLocation({
    id: 'watering-hole',
    name: 'The Watering Hole — Pictured Rocks',
    center: [46.5434, -86.3097],
    zoom: 14,
    description:
      'Pictured Rocks, Lake Superior — where all primals meet. ' +
      'Freshwater meeting point, ecoPrimals shared knowledge layer. ' +
      'Grand Portal Point on the largest freshwater lake on Earth.',
    expectedSources: ['mi-cad', 'osm-water', 'usgs-elevation', 'osm-buildings'],
  });

  // ── Gaia Basecamps — Two Houses, One Organism ──
  // REALITY SEED (2026-11-30): OSM ways + Kevin 3pt paint lock — NOT Nominatim Emily drift
  registerKnownLocation({
    id: 'polaris-basecamp',
    name: 'Polaris Basecamp — House 1 (Brain Side)',
    center: [42.6885563, -84.5432080],
    zoom: 21,
    description:
      '4422 Southgate Ave (RED) — ~1920s corner · OSM 737634273 · eastGate brain. ' +
      'BR lock Southgate×Samantha · reality seed for all far GIS knowns.',
    expectedSources: ['osm-buildings', 'parcels', 'osm-power', 'street-ground', 'meteorology'],
  });
  registerKnownLocation({
    id: 'south-pole',
    name: 'South Pole — House 2 (Extension Side)',
    center: [42.6885621, -84.5435265],
    zoom: 21,
    description:
      '641 Samantha Ave (BLUE) — ~1920s · OSM 737634274 · one lot west of 4422. ' +
      'Garage (GREEN) between · spine coil · soon sporeGate+milkGate+Slate7.',
    expectedSources: ['osm-buildings', 'parcels', 'osm-power', 'street-ground', 'meteorology'],
  });
  registerKnownLocation({
    id: 'southgate-samantha',
    name: 'Southgate × Samantha — Reality Seed Corner',
    center: [42.6886042, -84.5432722],
    zoom: 22,
    description:
      '4422 Southgate RED/GREEN cosmos control · BR mid House1+garage (not SE curb artifact). ' +
      'Project: projects/southgate-samantha.json · canonical protoKarya/footPrint.',
    expectedSources: ['osm-buildings', 'parcels', 'osm-power', 'street-ground', 'meteorology'],
  });
}

setManifestDefaultsInitializer(registerDefaultManifests);
