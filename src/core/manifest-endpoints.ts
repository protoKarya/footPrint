// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Default external endpoints — Michigan/East Lansing pack.
 */
import { endpointKey, registerEndpointIfAbsent } from './manifest.js';

export function registerDefaultEndpoints(): void {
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
  registerEndpointIfAbsent(endpointKey('open-meteo'), 'https://api.open-meteo.com/v1/forecast');
  registerEndpointIfAbsent(
    endpointKey('parcels-tiles'),
    'https://tiles.arcgis.com/tiles/KzeiCaQsMoeCfoCq/arcgis/rest/services/Regrid_Nationwide_Parcel_Boundaries_v1/MapServer/tile/{z}/{y}/{x}',
  );
}
