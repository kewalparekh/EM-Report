import {
  pgTable, serial, text, doublePrecision, integer, jsonb, boolean, unique,
} from 'drizzle-orm/pg-core';

/* Every NECB table carries a code_version column so 2011/2015/2017/2020 coexist. */

export const spaceTypes = pgTable('space_types', {
  id: serial('id').primaryKey(),
  codeVersion: text('code_version').notNull(),
  category: text('category').notNull(),
  subcategory: text('subcategory').notNull(),
  lpd: doublePrecision('lpd').notNull(),
  lpdSource: text('lpd_source').notNull().default('typical'),
  occupancyDensity: doublePrecision('occupancy_density').notNull(),
  equipmentDensity: doublePrecision('equipment_density').notNull(),
  occupancySchedule: text('occupancy_schedule'),
  lightingSchedule: text('lighting_schedule'),
  equipmentSchedule: text('equipment_schedule'),
  ventilationRef: text('ventilation_ref'),
}, (t) => ({ uq: unique('space_types_uq').on(t.codeVersion, t.category, t.subcategory) }));

export const schedules = pgTable('schedules', {
  id: serial('id').primaryKey(),
  codeVersion: text('code_version').notNull(),
  scheduleId: text('schedule_id').notNull(),
  type: text('type').notNull(),            // occupancy | lighting | equipment
  weekday: jsonb('weekday').notNull(),     // number[24]
  weekend: jsonb('weekend').notNull(),     // number[24]
}, (t) => ({ uq: unique('schedules_uq').on(t.codeVersion, t.scheduleId) }));

export const ventilation = pgTable('ventilation', {
  id: serial('id').primaryKey(),
  codeVersion: text('code_version').notNull(),
  ref: text('ref').notNull(),
  oaPerPerson: doublePrecision('oa_per_person').notNull().default(0),
  oaPerArea: doublePrecision('oa_per_area').notNull().default(0),
  exhaustPerArea: doublePrecision('exhaust_per_area').notNull().default(0),
  oaPerDwellingLs: doublePrecision('oa_per_dwelling_ls'),
}, (t) => ({ uq: unique('ventilation_uq').on(t.codeVersion, t.ref) }));

export const dhw = pgTable('dhw', {
  id: serial('id').primaryKey(),
  codeVersion: text('code_version').notNull(),
  buildingType: text('building_type').notNull(),
  peakFlowPerPerson: doublePrecision('peak_flow_per_person'),
  peakFlowPerArea: doublePrecision('peak_flow_per_area'),
  supplyTempC: doublePrecision('supply_temp_c').notNull().default(55),
  schedule: text('schedule'),
}, (t) => ({ uq: unique('dhw_uq').on(t.codeVersion, t.buildingType) }));

export const climateZones = pgTable('climate_zones', {
  id: serial('id').primaryKey(),
  codeVersion: text('code_version').notNull(),
  city: text('city').notNull(),
  province: text('province').notNull(),
  zone: text('zone').notNull(),
  hdd18: integer('hdd18').notNull(),
  cdd18: integer('cdd18').notNull().default(0),
  weatherFile: text('weather_file'),
}, (t) => ({ uq: unique('climate_zones_uq').on(t.codeVersion, t.city) }));

export const envelope = pgTable('envelope', {
  id: serial('id').primaryKey(),
  codeVersion: text('code_version').notNull(),
  zone: text('zone').notNull(),
  wallU: doublePrecision('wall_u').notNull(),
  roofU: doublePrecision('roof_u').notNull(),
  floorU: doublePrecision('floor_u').notNull(),
  fenestrationU: doublePrecision('fenestration_u').notNull(),
  doorU: doublePrecision('door_u').notNull(),
  fdwrMax: doublePrecision('fdwr_max').notNull().default(0.4),
  slabUnheatedRsi: doublePrecision('slab_unheated_rsi'),
  slabHeatedRsi: doublePrecision('slab_heated_rsi'),
  verified: boolean('verified').notNull().default(false),
}, (t) => ({ uq: unique('envelope_uq').on(t.codeVersion, t.zone) }));

export const lightingBuildingArea = pgTable('lighting_building_area', {
  id: serial('id').primaryKey(),
  codeVersion: text('code_version').notNull(),
  buildingType: text('building_type').notNull(),
  lpd: doublePrecision('lpd').notNull(),
  source: text('source').notNull().default('typical'),
}, (t) => ({ uq: unique('lighting_ba_uq').on(t.codeVersion, t.buildingType) }));

export const lightingExterior = pgTable('lighting_exterior', {
  id: serial('id').primaryKey(),
  codeVersion: text('code_version').notNull(),
  name: text('name').notNull(),
  value: doublePrecision('value').notNull(),
  unit: text('unit').notNull(),
}, (t) => ({ uq: unique('lighting_ext_uq').on(t.codeVersion, t.name) }));

export const templates = pgTable('templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  buildingType: text('building_type').notNull(),
});

export const templateSpaces = pgTable('template_spaces', {
  id: serial('id').primaryKey(),
  templateName: text('template_name').notNull(),
  category: text('category').notNull(),
  subcategory: text('subcategory').notNull(),
  areaShare: doublePrecision('area_share').notNull(),
});

export const schema = {
  spaceTypes, schedules, ventilation, dhw, climateZones, envelope,
  lightingBuildingArea, lightingExterior, templates, templateSpaces,
};
