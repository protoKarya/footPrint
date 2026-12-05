// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Manifest-driven source registration — discovers registrars at runtime
 * based on endpoint availability from the manifest registry.
 */

import { endpointKey, tryGetEndpoint, type EndpointKey } from '../core/manifest.js';
import { registerOSMSources } from './sources/osm.js';
import { registerParcelSource } from './sources/parcels.js';
import { registerFemaSource } from './sources/fema.js';
import { registerZoningSource } from './sources/zoning.js';
import { registerUSGSSource } from './sources/usgs.js';
import { registerSoilsSource } from './sources/soils.js';
import { registerMichiganSources } from './sources/michigan.js';
import { registerInfrastructureSources } from './sources/infrastructure.js';
import { registerLithosphereSource } from './sources/lithosphere.js';
import { registerWebsiteAtlasSource } from './sources/website-atlas.js';
import { registerPfasSource } from './sources/pfas.js';
import { registerCataSource } from './sources/cata.js';
import { registerGateBodySource } from './sources/gates.js';
import { registerMeshEarsSource } from './sources/mesh-ears.js';
import { registerCosmosTriSource } from './sources/cosmos-tri.js';
import { registerMichiganCadSource } from './sources/michigan-cad.js';
import { registerParksSources } from './sources/parks.js';
import { registerDepthHeightSource } from './sources/depth-height.js';
import { registerWaterFlowSource } from './sources/water-flow.js';
import { registerBodyKnnSource } from './sources/body-knn.js';
import { registerAdminBoundarySources } from './sources/admin-boundaries.js';
import { registerOsintTriSources } from './sources/osint-tri.js';
import { registerAuGoldenSource } from './sources/au-golden.js';
import { registerEarthWasIsNowSource } from './sources/earth-was-is-now.js';
import { registerUnescoHeritageSource } from './sources/unesco-heritage.js';
import { registerWorldCadSource } from './sources/world-cad.js';
import { registerPrivacyTriadSources } from './sources/privacy-triad.js';
import { registerLanWireRadioSource } from './sources/lan-wire-radio.js';
import { registerBrainTriadSource } from './sources/brain-triad.js';
import { registerLiveSignalTriSource } from './sources/live-signal-tri.js';
import { registerMercatorKenshiSources } from './sources/mercator-kenshi.js';
import { registerStreetGroundSource } from './sources/street-ground.js';
import { registerMeteorologySource } from './sources/meteorology.js';
import { registerLanIlluminateSource } from './sources/lan-illuminate.js';
import { registerLan1MountainsSource } from './sources/lan1-mountains.js';
import { registerLan1InnerOuterSources } from './sources/lan1-inner-outer.js';
import { registerSharedCompassSource } from './sources/shared-compass.js';
import { registerNorthPolarisSource } from './sources/north-polaris.js';
import { registerEurasiaDeeptimeSource } from './sources/eurasia-deeptime.js';
import { registerLarvaeErSources } from './sources/larvae-er.js';

interface SourceRegistrarEntry {
  readonly register: () => void;
  readonly endpointKeys: readonly EndpointKey[];
  /** When true, register even with no manifest endpoints (local/vendored data). */
  readonly always?: boolean;
}

const SOURCE_REGISTRARS: readonly SourceRegistrarEntry[] = [
  { register: registerOSMSources, endpointKeys: [endpointKey('overpass')] },
  { register: registerParcelSource, endpointKeys: [endpointKey('parcels-tiles')] },
  { register: registerFemaSource, endpointKeys: [endpointKey('nfhl')] },
  { register: registerZoningSource, endpointKeys: [endpointKey('zoning')] },
  { register: registerUSGSSource, endpointKeys: [endpointKey('epqs')] },
  { register: registerSoilsSource, endpointKeys: [endpointKey('nrcs-wms')] },
  { register: registerMichiganSources, endpointKeys: [endpointKey('mi-framework')] },
  { register: registerInfrastructureSources, endpointKeys: [endpointKey('overpass')] },
  { register: registerLithosphereSource, endpointKeys: [], always: true },
  { register: registerWebsiteAtlasSource, endpointKeys: [], always: true },
  { register: registerPfasSource, endpointKeys: [], always: true },
  { register: registerCataSource, endpointKeys: [endpointKey('overpass')], always: true },
  { register: registerGateBodySource, endpointKeys: [], always: true },
  { register: registerMeshEarsSource, endpointKeys: [], always: true },
  { register: registerCosmosTriSource, endpointKeys: [], always: true },
  { register: registerMichiganCadSource, endpointKeys: [], always: true },
  { register: registerParksSources, endpointKeys: [], always: true },
  { register: registerDepthHeightSource, endpointKeys: [], always: true },
  { register: registerWaterFlowSource, endpointKeys: [], always: true },
  { register: registerBodyKnnSource, endpointKeys: [], always: true },
  { register: registerAuGoldenSource, endpointKeys: [], always: true },
  { register: registerEarthWasIsNowSource, endpointKeys: [], always: true },
  { register: registerAdminBoundarySources, endpointKeys: [], always: true },
  { register: registerOsintTriSources, endpointKeys: [], always: true },
  { register: registerUnescoHeritageSource, endpointKeys: [], always: true },
  { register: registerWorldCadSource, endpointKeys: [], always: true },
  { register: registerPrivacyTriadSources, endpointKeys: [], always: true },
  { register: registerLanWireRadioSource, endpointKeys: [], always: true },
  { register: registerBrainTriadSource, endpointKeys: [], always: true },
  { register: registerLiveSignalTriSource, endpointKeys: [], always: true },
  { register: registerMercatorKenshiSources, endpointKeys: [], always: true },
  { register: registerStreetGroundSource, endpointKeys: [], always: true },
  { register: registerMeteorologySource, endpointKeys: [endpointKey('open-meteo')], always: true },
  { register: registerLanIlluminateSource, endpointKeys: [], always: true },
  { register: registerLan1MountainsSource, endpointKeys: [], always: true },
  { register: registerLan1InnerOuterSources, endpointKeys: [], always: true },
  { register: registerSharedCompassSource, endpointKeys: [], always: true },
  { register: registerNorthPolarisSource, endpointKeys: [], always: true },
  { register: registerEurasiaDeeptimeSource, endpointKeys: [], always: true },
  { register: registerLarvaeErSources, endpointKeys: [], always: true },
];
function endpointsAvailable(keys: readonly EndpointKey[]): boolean {
  if (keys.length === 0) return true;
  return keys.every((key) => tryGetEndpoint(key) !== undefined);
}

/** Register all data sources whose manifest endpoints are satisfied. */
export function registerAllSources(): void {
  for (const entry of SOURCE_REGISTRARS) {
    if (entry.always || endpointsAvailable(entry.endpointKeys)) {
      entry.register();
    }
  }
}

/** @alias registerAllSources */
export const registerSourcesFromManifest = registerAllSources;
