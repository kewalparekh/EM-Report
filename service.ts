import { and, eq } from 'drizzle-orm';
import { db } from './db';
import {
  spaceTypes, schedules, ventilation, dhw, climateZones, envelope,
  lightingBuildingArea, lightingExterior, templates, templateSpaces,
} from './schema';

export const DEFAULT_VERSION = 'NECB 2020';

/**
 * Postgres-backed equivalent of the file NECBLibraryService.
 * All reads are async; pass the code version (defaults to NECB 2020).
 */
export class NECBDbService {
  constructor(private version: string = DEFAULT_VERSION) {}
  withVersion(v: string) { return new NECBDbService(v); }

  /* space types — Pages 2 & 3 */
  async spaceTypes() {
    return db.select().from(spaceTypes).where(eq(spaceTypes.codeVersion, this.version));
  }
  async categories(): Promise<string[]> {
    const rows = await this.spaceTypes();
    return [...new Set(rows.map((r) => r.category))];
  }
  async subcategories(category: string): Promise<string[]> {
    const rows = await db.select().from(spaceTypes)
      .where(and(eq(spaceTypes.codeVersion, this.version), eq(spaceTypes.category, category)));
    return rows.map((r) => r.subcategory);
  }
  async getSpaceType(category: string, subcategory: string) {
    const [row] = await db.select().from(spaceTypes).where(and(
      eq(spaceTypes.codeVersion, this.version),
      eq(spaceTypes.category, category),
      eq(spaceTypes.subcategory, subcategory),
    ));
    return row;
  }

  /* schedules */
  async getSchedule(scheduleId: string) {
    const [row] = await db.select().from(schedules)
      .where(and(eq(schedules.codeVersion, this.version), eq(schedules.scheduleId, scheduleId)));
    return row;
  }

  /* ventilation */
  async getVentilation(ref: string) {
    const [row] = await db.select().from(ventilation)
      .where(and(eq(ventilation.codeVersion, this.version), eq(ventilation.ref, ref)));
    return row;
  }
  async ventilationFor(category: string, subcategory: string) {
    const st = await this.getSpaceType(category, subcategory);
    return st?.ventilationRef ? this.getVentilation(st.ventilationRef) : undefined;
  }

  /* dhw */
  async getDhw(buildingType: string) {
    const [row] = await db.select().from(dhw)
      .where(and(eq(dhw.codeVersion, this.version), eq(dhw.buildingType, buildingType)));
    return row;
  }

  /* climate */
  async cities(): Promise<string[]> {
    const rows = await db.select().from(climateZones).where(eq(climateZones.codeVersion, this.version));
    return rows.map((r) => r.city);
  }
  async getClimate(city: string) {
    const [row] = await db.select().from(climateZones)
      .where(and(eq(climateZones.codeVersion, this.version), eq(climateZones.city, city)));
    return row;
  }
  zoneFromHDD(hdd: number): string | null {
    if (!hdd || hdd <= 0) return null;
    if (hdd < 3000) return '4';
    if (hdd < 4000) return '5';
    if (hdd < 5000) return '6';
    if (hdd < 6000) return '7A';
    if (hdd < 7000) return '7B';
    return '8';
  }

  /* envelope */
  async getEnvelope(zone: string) {
    const [row] = await db.select().from(envelope)
      .where(and(eq(envelope.codeVersion, this.version), eq(envelope.zone, zone)));
    return row;
  }

  /* lighting */
  async buildingAreaLPD(buildingType: string) {
    const [row] = await db.select().from(lightingBuildingArea)
      .where(and(eq(lightingBuildingArea.codeVersion, this.version), eq(lightingBuildingArea.buildingType, buildingType)));
    return row?.lpd;
  }
  async exteriorLighting() {
    return db.select().from(lightingExterior).where(eq(lightingExterior.codeVersion, this.version));
  }

  /* templates (not versioned) */
  async getTemplate(name: string) {
    const [t] = await db.select().from(templates).where(eq(templates.name, name));
    if (!t) return undefined;
    const spaces = await db.select().from(templateSpaces).where(eq(templateSpaces.templateName, name));
    return { ...t, spaces };
  }
}

export const necb = new NECBDbService();
