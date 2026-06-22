/**
 * NECBLibraryService
 * The single point of access to NECB defaults. No component or table should
 * read JSON directly — everything goes through an instance of this service so
 * the active code version can be swapped without touching consuming code.
 */
import type {
  NECBLibrary, CodeVersion, ClimateZone,
  SpaceType, SpaceTypeSet, Schedule, VentilationRate, DhwRate,
  ClimateEntry, EnvelopeRequirement, LightingData,
} from './schema';

export class NECBLibraryService {
  private lib: NECBLibrary;
  private version: CodeVersion;

  constructor(lib: NECBLibrary, version?: CodeVersion) {
    this.lib = lib;
    this.version = version ?? lib.space_types.metadata.default_version;
  }

  /* ----- version control ----- */
  getVersion(): CodeVersion { return this.version; }
  setVersion(v: CodeVersion): void { this.version = v; }
  availableVersions(): CodeVersion[] { return this.lib.space_types.metadata.code_versions; }

  private pick<T>(file: { data: Partial<Record<CodeVersion, T>> }): T {
    return (file.data[this.version] ?? file.data[file === this.lib.space_types ? this.version : this.version]) as T
      ?? (Object.values(file.data)[0] as T);
  }

  /* ----- space types (Pages 2 & 3) ----- */
  spaceTypes(): SpaceTypeSet { return this.pick(this.lib.space_types); }
  categories(): string[] { return Object.keys(this.spaceTypes()); }
  subcategories(category: string): string[] {
    return Object.keys(this.spaceTypes()[category] ?? {});
  }
  getSpaceType(category: string, subcategory: string): SpaceType | undefined {
    return this.spaceTypes()[category]?.[subcategory];
  }
  /** Find a space type by subcategory name across all categories (first match). */
  findSubcategory(subcategory: string): SpaceType | undefined {
    for (const cat of Object.values(this.spaceTypes())) {
      if (cat[subcategory]) return cat[subcategory];
    }
    return undefined;
  }

  /* ----- schedules ----- */
  getSchedule(id: string): Schedule | undefined { return this.pick(this.lib.schedules)[id]; }
  schedulesFor(category: string, subcategory: string) {
    const st = this.getSpaceType(category, subcategory);
    if (!st) return undefined;
    return {
      occupancy: this.getSchedule(st.occupancy_schedule),
      lighting: this.getSchedule(st.lighting_schedule),
      equipment: this.getSchedule(st.equipment_schedule),
    };
  }

  /* ----- ventilation ----- */
  getVentilation(ref: string): VentilationRate | undefined { return this.pick(this.lib.ventilation)[ref]; }
  ventilationFor(category: string, subcategory: string): VentilationRate | undefined {
    const st = this.getSpaceType(category, subcategory);
    return st ? this.getVentilation(st.ventilation_ref) : undefined;
  }

  /* ----- DHW ----- */
  getDhw(buildingType: string): DhwRate | undefined { return this.pick(this.lib.dhw)[buildingType]; }

  /* ----- climate ----- */
  cities(): string[] { return Object.keys(this.pick(this.lib.climate_zones)); }
  getClimate(city: string): ClimateEntry | undefined { return this.pick(this.lib.climate_zones)[city]; }
  /** Derive zone from HDD using the published NECB bands. */
  zoneFromHDD(hdd: number): ClimateZone | null {
    if (!hdd || hdd <= 0) return null;
    if (hdd < 3000) return '4';
    if (hdd < 4000) return '5';
    if (hdd < 5000) return '6';
    if (hdd < 6000) return '7A';
    if (hdd < 7000) return '7B';
    return '8';
  }

  /* ----- envelope ----- */
  getEnvelope(zone: ClimateZone): EnvelopeRequirement | undefined {
    return this.pick(this.lib.envelope)[zone];
  }

  /* ----- lighting ----- */
  lighting(): LightingData { return this.pick(this.lib.lighting); }
  buildingAreaLPD(buildingType: string): number | undefined {
    return this.lighting().building_area_method[buildingType]?.lpd;
  }
}
