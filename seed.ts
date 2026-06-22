/**
 * Seed Neon from the JSON library.
 * Run after `drizzle-kit push`:  npm run seed
 * Idempotent: clears each table then re-inserts from ../necb-library/*.json
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { db } from './db';
import {
  spaceTypes, schedules, ventilation, dhw, climateZones, envelope,
  lightingBuildingArea, lightingExterior, templates, templateSpaces,
} from './schema';

const here = dirname(fileURLToPath(import.meta.url));
const LIB = resolve(here, '../../necb-library');           // adjust if you place the folder elsewhere
const load = (f: string) => JSON.parse(readFileSync(resolve(LIB, f), 'utf8'));

async function seed() {
  const st = load('space_types.json').data;
  const sch = load('schedules.json').data;
  const vent = load('ventilation.json').data;
  const water = load('dhw.json').data;
  const climate = load('climate_zones.json').data;
  const env = load('envelope.json');
  const light = load('lighting.json').data;
  const tpl = load('templates.json').templates;

  // wipe (order doesn't matter — no FKs)
  await Promise.all([
    db.delete(spaceTypes), db.delete(schedules), db.delete(ventilation), db.delete(dhw),
    db.delete(climateZones), db.delete(envelope), db.delete(lightingBuildingArea),
    db.delete(lightingExterior), db.delete(templates), db.delete(templateSpaces),
  ]);

  // space_types
  const stRows: any[] = [];
  for (const [v, cats] of Object.entries<any>(st)) {
    for (const [category, subs] of Object.entries<any>(cats)) {
      for (const [subcategory, s] of Object.entries<any>(subs)) {
        stRows.push({
          codeVersion: v, category, subcategory,
          lpd: s.lpd, lpdSource: s.lpd_source,
          occupancyDensity: s.occupancy_density, equipmentDensity: s.equipment_density,
          occupancySchedule: s.occupancy_schedule, lightingSchedule: s.lighting_schedule,
          equipmentSchedule: s.equipment_schedule, ventilationRef: s.ventilation_ref,
        });
      }
    }
  }
  if (stRows.length) await db.insert(spaceTypes).values(stRows);

  // schedules
  const scRows: any[] = [];
  for (const [v, set] of Object.entries<any>(sch)) {
    for (const [scheduleId, s] of Object.entries<any>(set)) {
      scRows.push({ codeVersion: v, scheduleId, type: s.type, weekday: s.weekday, weekend: s.weekend });
    }
  }
  if (scRows.length) await db.insert(schedules).values(scRows);

  // ventilation
  const vRows: any[] = [];
  for (const [v, set] of Object.entries<any>(vent)) {
    for (const [ref, x] of Object.entries<any>(set)) {
      vRows.push({ codeVersion: v, ref, oaPerPerson: x.oa_per_person, oaPerArea: x.oa_per_area, exhaustPerArea: x.exhaust_per_area, oaPerDwellingLs: x.oa_per_dwelling_ls ?? null });
    }
  }
  if (vRows.length) await db.insert(ventilation).values(vRows);

  // dhw
  const dRows: any[] = [];
  for (const [v, set] of Object.entries<any>(water)) {
    for (const [buildingType, x] of Object.entries<any>(set)) {
      dRows.push({ codeVersion: v, buildingType, peakFlowPerPerson: x.peak_flow_per_person, peakFlowPerArea: x.peak_flow_per_area, supplyTempC: x.supply_temp_c, schedule: x.schedule });
    }
  }
  if (dRows.length) await db.insert(dhw).values(dRows);

  // climate
  const cRows: any[] = [];
  for (const [v, set] of Object.entries<any>(climate)) {
    for (const [city, x] of Object.entries<any>(set)) {
      cRows.push({ codeVersion: v, city, province: x.province, zone: x.zone, hdd18: x.hdd18, cdd18: x.cdd18, weatherFile: x.weather_file });
    }
  }
  if (cRows.length) await db.insert(climateZones).values(cRows);

  // envelope (file carries top-level metadata.verified)
  const verified = !!env.metadata?.verified;
  const eRows: any[] = [];
  for (const [v, set] of Object.entries<any>(env.data)) {
    for (const [zone, x] of Object.entries<any>(set)) {
      eRows.push({ codeVersion: v, zone, wallU: x.wall_u, roofU: x.roof_u, floorU: x.floor_u, fenestrationU: x.fenestration_u, doorU: x.door_u, fdwrMax: x.fdwr_max, slabUnheatedRsi: x.slab_unheated_rsi ?? null, slabHeatedRsi: x.slab_heated_rsi ?? null, verified });
    }
  }
  if (eRows.length) await db.insert(envelope).values(eRows);

  // lighting
  const baRows: any[] = []; const extRows: any[] = [];
  for (const [v, set] of Object.entries<any>(light)) {
    for (const [buildingType, x] of Object.entries<any>(set.building_area_method || {})) {
      baRows.push({ codeVersion: v, buildingType, lpd: x.lpd, source: x.source });
    }
    for (const [name, x] of Object.entries<any>(set.exterior || {})) {
      extRows.push({ codeVersion: v, name, value: x.value, unit: x.unit });
    }
  }
  if (baRows.length) await db.insert(lightingBuildingArea).values(baRows);
  if (extRows.length) await db.insert(lightingExterior).values(extRows);

  // templates
  const tRows: any[] = []; const tsRows: any[] = [];
  for (const [name, t] of Object.entries<any>(tpl)) {
    tRows.push({ name, buildingType: t.building_type });
    for (const s of t.spaces) tsRows.push({ templateName: name, category: s.category, subcategory: s.subcategory, areaShare: s.area_share });
  }
  if (tRows.length) await db.insert(templates).values(tRows);
  if (tsRows.length) await db.insert(templateSpaces).values(tsRows);

  console.log(`Seeded: ${stRows.length} space types, ${scRows.length} schedules, ${vRows.length} ventilation, ${dRows.length} dhw, ${cRows.length} climate, ${eRows.length} envelope, ${baRows.length}+${extRows.length} lighting, ${tRows.length} templates.`);
}

seed().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
