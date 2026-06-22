/**
 * NECB Library entry point.
 * Loads the seven JSON files, validates them at startup, and exposes a
 * configured NECBLibraryService. Import { necb } anywhere in the app.
 *
 * resolveJsonModule + esModuleInterop must be enabled in tsconfig.
 */
import spaceTypes from './space_types.json';
import schedules from './schedules.json';
import ventilation from './ventilation.json';
import dhw from './dhw.json';
import climateZones from './climate_zones.json';
import envelope from './envelope.json';
import lighting from './lighting.json';

import type { NECBLibrary, CodeVersion } from './schema';
import { assertLibraryValid } from './validate';
import { NECBLibraryService } from './necbLibraryService';

export const library = {
  space_types: spaceTypes,
  schedules,
  ventilation,
  dhw,
  climate_zones: climateZones,
  envelope,
  lighting,
} as unknown as NECBLibrary;

// Fails loudly if any file is malformed.
assertLibraryValid(library);

export function createService(version?: CodeVersion): NECBLibraryService {
  return new NECBLibraryService(library, version);
}

/** Default singleton used across the app. */
export const necb = createService();

export * from './schema';
export { NECBLibraryService } from './necbLibraryService';
export { validateLibrary } from './validate';
