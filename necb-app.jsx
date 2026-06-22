import React, { useState, useMemo, useRef } from 'react';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts';
import * as XLSX from 'xlsx';
import {
  Building2, Ruler, Zap, Library, ChevronLeft, ChevronRight,
  Plus, Copy, Trash2, Download, Upload, Printer, AlertTriangle,
  CheckCircle2, FileText, FileSpreadsheet, Info, ClipboardList,
} from 'lucide-react';

/* =========================================================================
   NECB 2020 reference data
   - LPD values flagged necb2020 are confirmed against published NECB 2020
     space-by-space figures. Values flagged typical are editable modelling
     defaults to verify against NECB 2020 Table 4.2.1.6 for your project.
   - Occupant density (m2/person) and equipment power density (W/m2) are not
     prescribed by NECB the way LPD is; these are typical modelling defaults.
   ========================================================================= */
/* Space-type entry shorthand: [lpd, lpd_source, occupancy_density, equipment_density, ventilation_ref] */
const ST = (lpd, src, occ, epd, vent) => ({
  lpd, lpd_source: src, occupancy_density: occ, equipment_density: epd, ventilation_ref: vent,
  occupancy_schedule: 'common_occ', lighting_schedule: 'common_lighting', equipment_schedule: 'common_equipment',
});
const CORRIDOR = ST(4.4, 'necb2020', 92.9, 1.0, 'corridor');
const WASHROOM = ST(6.8, 'necb2020', 92.9, 1.0, 'washroom');
const STORAGE = ST(5.5, 'necb2020', 92.9, 2.0, 'storage');

/* =========================================================================
   NECB_DB — the centralized, versioned data layer (mirrors /necb-library JSON).
   No component reads these objects directly; everything goes through makeService.
   ========================================================================= */
const NECB_DB = {
  meta: { versions: ['NECB 2020', 'NECB 2017'], default: 'NECB 2020' },
  space_types: {
    'NECB 2020': {
      'Office': {
        'Open Office': ST(7.5, 'typical', 18.6, 7.5, 'office'),
        'Private Office': ST(8.0, 'necb2020', 23.0, 7.5, 'office'),
        'Conference Room': ST(9.7, 'typical', 2.5, 5.0, 'conference'),
        'Lobby': ST(7.0, 'necb2020', 10.0, 2.0, 'lobby'),
        'Corridor': CORRIDOR, 'Storage': STORAGE, 'Washroom': WASHROOM,
      },
      'Retail': {
        'Sales Area': ST(11.3, 'necb2020', 6.7, 5.0, 'retail'),
        'Storage': STORAGE,
        'Back of House': ST(5.5, 'typical', 27.9, 5.0, 'storage'),
        'Corridor': CORRIDOR, 'Washroom': WASHROOM,
      },
      'School': {
        'Classroom': ST(7.6, 'typical', 3.7, 7.5, 'classroom'),
        'Library': ST(8.3, 'typical', 10.0, 7.5, 'library'),
        'Gymnasium': ST(8.0, 'typical', 3.7, 2.0, 'gymnasium'),
        'Cafeteria': ST(7.0, 'typical', 1.4, 10.0, 'cafeteria'),
        'Office': ST(8.0, 'necb2020', 23.0, 7.5, 'office'),
        'Corridor': CORRIDOR, 'Washroom': WASHROOM,
      },
      'Apartment': {
        'Suite': ST(5.0, 'necb2020', 37.2, 5.0, 'dwelling'),
        'Corridor': CORRIDOR,
        'Amenity Space': ST(6.3, 'typical', 9.3, 5.0, 'lobby'),
        'Lobby': ST(7.0, 'necb2020', 10.0, 2.0, 'lobby'),
        'Storage': STORAGE,
      },
      'Healthcare': {
        'Patient Room': ST(6.7, 'typical', 9.3, 5.0, 'patient_room'),
        'Operating Room': ST(22.0, 'typical', 5.0, 15.0, 'operating_room'),
        'Waiting Area': ST(6.3, 'typical', 4.6, 2.0, 'waiting'),
        'Laboratory': ST(11.3, 'typical', 10.0, 20.0, 'laboratory'),
        'Corridor': CORRIDOR, 'Washroom': WASHROOM,
      },
      'Warehouse': {
        'Storage Area': ST(5.5, 'necb2020', 185.8, 2.0, 'warehouse'),
        'Loading Dock': ST(5.5, 'typical', 185.8, 2.0, 'warehouse'),
        'Office': ST(8.0, 'necb2020', 23.0, 7.5, 'office'),
      },
      'Common / Support': {
        'Corridor': CORRIDOR, 'Washroom': WASHROOM, 'Storage': STORAGE,
        'Stairway': ST(5.3, 'necb2020', 92.9, 1.0, 'corridor'),
        'Electrical/Mechanical': ST(4.6, 'necb2020', 185.8, 2.0, 'mechanical'),
        'Lobby': ST(7.0, 'necb2020', 10.0, 2.0, 'lobby'),
        'Parking Garage': ST(1.5, 'necb2020', 185.8, 1.0, 'parking'),
        'Lounge': ST(6.3, 'necb2020', 9.3, 5.0, 'lobby'),
        'Multi-purpose Room': ST(10.5, 'necb2020', 3.7, 5.0, 'conference'),
        'Fitness Centre': ST(9.6, 'necb2020', 9.3, 5.0, 'fitness'),
      },
    },
    'NECB 2017': {
      'Office': {
        'Open Office': ST(8.5, 'necb2017', 18.6, 7.5, 'office'),
        'Private Office': ST(10.0, 'necb2017', 23.0, 7.5, 'office'),
        'Corridor': { ...CORRIDOR, lpd: 7.1, lpd_source: 'necb2017' },
        'Storage': { ...STORAGE, lpd: 10.4, lpd_source: 'necb2017' }, 'Washroom': { ...WASHROOM, lpd: 9.1, lpd_source: 'necb2017' },
      },
    },
  },
  climate_zones: {
    'NECB 2020': {
      'Vancouver': { province: 'BC', zone: '4', hdd18: 2825, cdd18: 40, weather_file: 'CAN_BC_Vancouver.Intl.AP_CWEC2020.epw' },
      'Victoria': { province: 'BC', zone: '4', hdd18: 2650, cdd18: 20, weather_file: 'CAN_BC_Victoria.Intl.AP_CWEC2020.epw' },
      'Kelowna': { province: 'BC', zone: '5', hdd18: 3400, cdd18: 240, weather_file: 'CAN_BC_Kelowna.AP_CWEC2020.epw' },
      'Toronto': { province: 'ON', zone: '5', hdd18: 3520, cdd18: 360, weather_file: 'CAN_ON_Toronto.Intl.AP_CWEC2020.epw' },
      'Hamilton': { province: 'ON', zone: '5', hdd18: 3500, cdd18: 300, weather_file: 'CAN_ON_Hamilton.AP_CWEC2020.epw' },
      'Windsor': { province: 'ON', zone: '5', hdd18: 3400, cdd18: 460, weather_file: 'CAN_ON_Windsor.AP_CWEC2020.epw' },
      'Halifax': { province: 'NS', zone: '6', hdd18: 4000, cdd18: 110, weather_file: 'CAN_NS_Halifax.Intl.AP_CWEC2020.epw' },
      'Fredericton': { province: 'NB', zone: '6', hdd18: 4670, cdd18: 180, weather_file: 'CAN_NB_Fredericton.AP_CWEC2020.epw' },
      'Montreal': { province: 'QC', zone: '6', hdd18: 4200, cdd18: 300, weather_file: 'CAN_QC_Montreal.Intl.AP_CWEC2020.epw' },
      'Ottawa': { province: 'ON', zone: '6', hdd18: 4500, cdd18: 290, weather_file: 'CAN_ON_Ottawa.Intl.AP_CWEC2020.epw' },
      "St. John's": { province: 'NL', zone: '6', hdd18: 4800, cdd18: 30, weather_file: 'CAN_NL_St.Johns.AP_CWEC2020.epw' },
      'Thunder Bay': { province: 'ON', zone: '7A', hdd18: 5650, cdd18: 120, weather_file: 'CAN_ON_Thunder.Bay.AP_CWEC2020.epw' },
      'Quebec City': { province: 'QC', zone: '7A', hdd18: 5080, cdd18: 180, weather_file: 'CAN_QC_Quebec.City.AP_CWEC2020.epw' },
      'Calgary': { province: 'AB', zone: '7A', hdd18: 5000, cdd18: 60, weather_file: 'CAN_AB_Calgary.Intl.AP_CWEC2020.epw' },
      'Edmonton': { province: 'AB', zone: '7A', hdd18: 5120, cdd18: 50, weather_file: 'CAN_AB_Edmonton.Intl.AP_CWEC2020.epw' },
      'Regina': { province: 'SK', zone: '7A', hdd18: 5600, cdd18: 190, weather_file: 'CAN_SK_Regina.Intl.AP_CWEC2020.epw' },
      'Saskatoon': { province: 'SK', zone: '7A', hdd18: 5700, cdd18: 170, weather_file: 'CAN_SK_Saskatoon.AP_CWEC2020.epw' },
      'Winnipeg': { province: 'MB', zone: '7A', hdd18: 5670, cdd18: 230, weather_file: 'CAN_MB_Winnipeg.Intl.AP_CWEC2020.epw' },
      'Fort McMurray': { province: 'AB', zone: '7B', hdd18: 6250, cdd18: 60, weather_file: 'CAN_AB_Fort.McMurray.AP_CWEC2020.epw' },
      'Whitehorse': { province: 'YT', zone: '7B', hdd18: 6580, cdd18: 10, weather_file: 'CAN_YT_Whitehorse.AP_CWEC2020.epw' },
      'Yellowknife': { province: 'NT', zone: '8', hdd18: 8170, cdd18: 30, weather_file: 'CAN_NT_Yellowknife.AP_CWEC2020.epw' },
      'Iqaluit': { province: 'NU', zone: '8', hdd18: 9970, cdd18: 0, weather_file: 'CAN_NU_Iqaluit.AP_CWEC2020.epw' },
    },
  },
  ventilation: {
    'NECB 2020': {
      office: { oa_per_person: 2.5, oa_per_area: 0.3, exhaust_per_area: 0.0 },
      conference: { oa_per_person: 2.5, oa_per_area: 0.3, exhaust_per_area: 0.0 },
      lobby: { oa_per_person: 2.5, oa_per_area: 0.3, exhaust_per_area: 0.0 },
      corridor: { oa_per_person: 0.0, oa_per_area: 0.3, exhaust_per_area: 0.0 },
      storage: { oa_per_person: 0.0, oa_per_area: 0.6, exhaust_per_area: 0.0 },
      washroom: { oa_per_person: 0.0, oa_per_area: 0.0, exhaust_per_area: 2.5 },
      mechanical: { oa_per_person: 0.0, oa_per_area: 0.3, exhaust_per_area: 0.0 },
      parking: { oa_per_person: 0.0, oa_per_area: 0.0, exhaust_per_area: 3.7 },
      retail: { oa_per_person: 3.8, oa_per_area: 0.6, exhaust_per_area: 0.0 },
      classroom: { oa_per_person: 5.0, oa_per_area: 0.6, exhaust_per_area: 0.0 },
      library: { oa_per_person: 2.5, oa_per_area: 0.6, exhaust_per_area: 0.0 },
      gymnasium: { oa_per_person: 10.0, oa_per_area: 0.3, exhaust_per_area: 0.0 },
      cafeteria: { oa_per_person: 3.8, oa_per_area: 0.9, exhaust_per_area: 0.0 },
      dwelling: { oa_per_person: 0.0, oa_per_area: 0.0, exhaust_per_area: 0.0 },
      patient_room: { oa_per_person: 13.0, oa_per_area: 0.0, exhaust_per_area: 0.0 },
      operating_room: { oa_per_person: 30.0, oa_per_area: 0.0, exhaust_per_area: 0.0 },
      waiting: { oa_per_person: 3.8, oa_per_area: 0.3, exhaust_per_area: 0.0 },
      laboratory: { oa_per_person: 5.0, oa_per_area: 0.9, exhaust_per_area: 5.0 },
      warehouse: { oa_per_person: 0.0, oa_per_area: 0.3, exhaust_per_area: 0.0 },
      fitness: { oa_per_person: 10.0, oa_per_area: 0.3, exhaust_per_area: 0.0 },
    },
  },
  envelope: {
    'NECB 2020': {
      '4': { wall_u: 0.315, roof_u: 0.193, floor_u: 0.227, fenestration_u: 1.90, door_u: 1.90, fdwr_max: 0.40 },
      '5': { wall_u: 0.278, roof_u: 0.156, floor_u: 0.183, fenestration_u: 1.90, door_u: 1.90, fdwr_max: 0.40 },
      '6': { wall_u: 0.247, roof_u: 0.138, floor_u: 0.183, fenestration_u: 1.90, door_u: 1.90, fdwr_max: 0.40 },
      '7A': { wall_u: 0.210, roof_u: 0.121, floor_u: 0.162, fenestration_u: 1.60, door_u: 1.60, fdwr_max: 0.40 },
      '7B': { wall_u: 0.210, roof_u: 0.121, floor_u: 0.162, fenestration_u: 1.60, door_u: 1.60, fdwr_max: 0.40 },
      '8': { wall_u: 0.183, roof_u: 0.105, floor_u: 0.142, fenestration_u: 1.40, door_u: 1.40, fdwr_max: 0.40 },
    },
    'NECB 2017': {
      '4': { wall_u: 0.315, roof_u: 0.193, floor_u: 0.227, fenestration_u: 1.90, door_u: 1.90, fdwr_max: 0.40 },
      '5': { wall_u: 0.278, roof_u: 0.156, floor_u: 0.183, fenestration_u: 1.90, door_u: 1.90, fdwr_max: 0.40 },
      '6': { wall_u: 0.247, roof_u: 0.138, floor_u: 0.183, fenestration_u: 2.20, door_u: 2.20, fdwr_max: 0.40 },
      '7A': { wall_u: 0.210, roof_u: 0.121, floor_u: 0.162, fenestration_u: 2.20, door_u: 2.20, fdwr_max: 0.40 },
      '7B': { wall_u: 0.210, roof_u: 0.121, floor_u: 0.162, fenestration_u: 2.20, door_u: 2.20, fdwr_max: 0.40 },
      '8': { wall_u: 0.183, roof_u: 0.105, floor_u: 0.142, fenestration_u: 2.40, door_u: 2.40, fdwr_max: 0.40 },
    },
  },
  lighting: {
    'NECB 2020': {
      building_area_method: {
        'Office': 7.6, 'Retail': 10.8, 'School': 8.6, 'Apartment': 5.4,
        'Healthcare': 10.0, 'Warehouse': 5.4, 'Hotel': 7.5, 'Assembly': 9.0,
      },
      exterior: {
        'Parking lots and drives': '1.6 W/m²', 'Walkways (<3 m)': '3.3 W/m',
        'Building entrance canopy': '13.0 W/m²', 'Building facade': '2.0 W/m²',
      },
    },
  },
  dhw: {
    'NECB 2020': {
      'Office': { per_person: 4.0, supply_temp_c: 55 }, 'School': { per_person: 6.0, supply_temp_c: 55 },
      'Apartment': { per_person: 90.0, supply_temp_c: 55 }, 'Retail': { per_person: 2.0, supply_temp_c: 55 },
      'Healthcare': { per_person: 100.0, supply_temp_c: 60 }, 'Warehouse': { per_person: 2.0, supply_temp_c: 55 },
    },
  },
  schedules: {
    'NECB 2020': {
      office_occ: 'occupancy', office_lighting: 'lighting', office_equipment: 'equipment',
      school_occ: 'occupancy', school_lighting: 'lighting', school_equipment: 'equipment',
      retail_occ: 'occupancy', retail_lighting: 'lighting', retail_equipment: 'equipment',
      residential_occ: 'occupancy', residential_lighting: 'lighting', residential_equipment: 'equipment',
      healthcare_occ: 'occupancy', healthcare_lighting: 'lighting', healthcare_equipment: 'equipment',
      warehouse_occ: 'occupancy', warehouse_lighting: 'lighting',
      common_occ: 'occupancy', common_lighting: 'lighting', common_equipment: 'equipment',
      kitchen_equipment: 'equipment', lab_equipment: 'equipment',
    },
  },
  templates: {
    'Office': { building_type: 'Office', spaces: [['Office', 'Open Office', 0.55], ['Office', 'Private Office', 0.12], ['Office', 'Conference Room', 0.08], ['Office', 'Lobby', 0.05], ['Office', 'Corridor', 0.10], ['Office', 'Washroom', 0.05], ['Common / Support', 'Electrical/Mechanical', 0.05]] },
    'School': { building_type: 'School / education', spaces: [['School', 'Classroom', 0.50], ['School', 'Library', 0.08], ['School', 'Gymnasium', 0.12], ['School', 'Cafeteria', 0.08], ['School', 'Office', 0.05], ['School', 'Corridor', 0.12], ['School', 'Washroom', 0.05]] },
    'Apartment': { building_type: 'Multi-unit residential', spaces: [['Apartment', 'Suite', 0.78], ['Apartment', 'Corridor', 0.10], ['Apartment', 'Amenity Space', 0.04], ['Apartment', 'Lobby', 0.03], ['Apartment', 'Storage', 0.05]] },
    'Retail': { building_type: 'Retail / mercantile', spaces: [['Retail', 'Sales Area', 0.72], ['Retail', 'Storage', 0.12], ['Retail', 'Back of House', 0.10], ['Retail', 'Washroom', 0.06]] },
    'Healthcare': { building_type: 'Healthcare / hospital', spaces: [['Healthcare', 'Patient Room', 0.45], ['Healthcare', 'Operating Room', 0.08], ['Healthcare', 'Waiting Area', 0.10], ['Healthcare', 'Laboratory', 0.10], ['Healthcare', 'Corridor', 0.17], ['Healthcare', 'Washroom', 0.10]] },
    'Warehouse': { building_type: 'Warehouse / storage', spaces: [['Warehouse', 'Storage Area', 0.82], ['Warehouse', 'Loading Dock', 0.10], ['Warehouse', 'Office', 0.08]] },
  },
};

/* Centralized read API. Components call svc.*, never NECB_DB directly. */
function makeService(db, version) {
  const v = version && db.space_types[version] ? version : db.meta.default;
  const pick = (file) => db[file][v] || db[file][db.meta.default] || Object.values(db[file])[0] || {};
  return {
    version: v,
    versions: db.meta.versions,
    spaceTypes: () => pick('space_types'),
    categories: () => Object.keys(pick('space_types')),
    subcategories: (cat) => Object.keys(pick('space_types')[cat] || {}),
    getSpaceType: (cat, sub) => pick('space_types')[cat]?.[sub],
    findSub: (sub) => { for (const c of Object.values(pick('space_types'))) if (c[sub]) return c[sub]; return undefined; },
    cities: () => Object.keys(pick('climate_zones')),
    getClimate: (city) => pick('climate_zones')[city],
    climate: () => pick('climate_zones'),
    ventilation: () => pick('ventilation'),
    getVent: (ref) => pick('ventilation')[ref],
    ventFor: (cat, sub) => { const st = pick('space_types')[cat]?.[sub]; return st ? pick('ventilation')[st.ventilation_ref] : undefined; },
    envelope: () => pick('envelope'),
    getEnvelope: (zone) => pick('envelope')[zone],
    lighting: () => pick('lighting'),
    dhw: () => pick('dhw'),
    schedules: () => pick('schedules'),
    templates: () => db.templates,
  };
}

const BUILDING_TYPES = ['Office', 'Retail / mercantile', 'School / education', 'Multi-unit residential', 'Healthcare / hospital', 'Hotel / motel', 'Warehouse / storage', 'Assembly / community', 'Mixed-use', 'Other'];
const PROVINCES = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];

/* NECB climate zone from HDD (base 18 C) */
function climateZone(hdd) {
  const h = Number(hdd);
  if (!h || h <= 0) return null;
  if (h < 3000) return '4';
  if (h < 4000) return '5';
  if (h < 5000) return '6';
  if (h < 6000) return '7A';
  if (h < 7000) return '7B';
  return '8';
}

/* ---------- formatting helpers ---------- */
const n = (v) => { const f = parseFloat(v); return isNaN(f) ? null : f; };
const fmt = (v, d = 1) => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v, d = 1) => v == null || isNaN(v) ? '—' : `${v.toFixed(d)}%`;
const uid = () => Math.random().toString(36).slice(2, 9);

const CHART_TEAL = '#0e7c75';
const CHART_AMBER = '#b4690e';
const PIE_COLORS = ['#0e7c75', '#b4690e', '#3b82a6', '#7c8b3a', '#a65a8e', '#5a6b7a', '#c98a3a', '#4a9c8e', '#8e6a4a', '#6a7c9c'];

/* =========================================================================
   Root
   ========================================================================= */
export default function NECBApp() {
  const [page, setPage] = useState('project');
  const [collapsed, setCollapsed] = useState(false);

  const [project, setProject] = useState({
    name: '', number: '', client: '', consultant: '', modeller: '',
    type: '', subType: '', province: '', city: '',
    weatherFile: '', hdd: '',
    gfa: '', cfa: '', floors: '',
    software: '', necbVersion: 'NECB 2020', notes: '',
  });

  const [spaces, setSpaces] = useState([
    { id: uid(), category: 'Office', subcategory: 'Open Office', area: '', notes: '' },
  ]);

  // proposed adjustments keyed by space-type name -> { lpd:{mode,val}, epd:{...}, occ:{...} }
  const [adjust, setAdjust] = useState({});
  const [db, setDb] = useState(NECB_DB);
  const version = project.necbVersion;
  const svc = useMemo(() => makeService(db, version), [db, version]);

  const setP = (k, v) => setProject((p) => ({ ...p, [k]: v }));

  const NAV = [
    { id: 'project', label: 'Project Information', icon: Building2 },
    { id: 'areas',   label: 'Building Area Breakdown', icon: Ruler },
    { id: 'loads',   label: 'Internal Loads & Schedules', icon: Zap },
    { id: 'library', label: 'NECB Library Manager', icon: Library },
    { id: 'report',  label: 'Report', icon: ClipboardList },
  ];

  const zone = climateZone(project.hdd);

  /* ----- export helpers ----- */
  const download = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  };
  const exportJSON = () => {
    const data = { project, spaces, adjust, db, exported: new Date().toISOString() };
    download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      `${project.number || 'project'}-necb.json`);
  };
  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const projRows = Object.entries(project).map(([k, v]) => ({ Field: k, Value: v }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(projRows), 'Project');
    const areaRows = spaces.map((s) => ({
      Category: s.category, Subcategory: s.subcategory, 'Area (m2)': n(s.area) ?? '', Notes: s.notes,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(areaRows), 'Areas');
    const loadRows = computedLoads.rows.map((r) => ({
      'Space Type': r.name, 'Area (m2)': r.area,
      'Baseline LPD': r.lpdBase, 'Proposed LPD': r.lpdProp,
      'Baseline EPD': r.epdBase, 'Proposed EPD': r.epdProp,
      'Baseline Occ (m2/p)': r.occBase, 'Proposed Occ (m2/p)': r.occProp,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(loadRows), 'Internal Loads');
    XLSX.writeFile(wb, `${project.number || 'project'}-necb.xlsx`);
  };
  const exportWord = () => {
    const html = buildReportHTML(project, spaces, computedLoads, zone);
    download(new Blob([html], { type: 'application/msword' }), `${project.number || 'project'}-report.doc`);
  };
  const printReport = () => { setPage('report'); setTimeout(() => window.print(), 120); };

  /* ----- shared computed loads (used by Loads page + exports) ----- */
  const computedLoads = useMemo(() => computeLoads(spaces, svc, adjust), [spaces, svc, adjust]);

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-800" style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}>
      <style>{`@media print { @page { size: A4; margin: 16mm; } html, body { background:#fff !important; } .report-sheet { box-shadow:none !important; } table { page-break-inside:auto; } tr { page-break-inside:avoid; } thead { display:table-header-group; } section { break-inside:avoid; } }`}</style>
      {/* Sidebar */}
      <aside className={`${collapsed ? 'w-16' : 'w-64'} shrink-0 bg-teal-900 text-teal-50 flex flex-col transition-all duration-200 sticky top-0 h-screen print:hidden`}>
        <div className="px-4 py-4 border-b border-white/10 flex items-center gap-2">
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[10px] font-bold tracking-widest text-teal-300 uppercase">{version}</div>
              <div className="text-sm font-semibold text-white truncate">{project.name || 'Untitled project'}</div>
              <div className="text-[11px] text-teal-300/80 truncate">{[project.city, project.province].filter(Boolean).join(', ') || 'No location set'}</div>
            </div>
          )}
          <button onClick={() => setCollapsed((c) => !c)}
            className="ml-auto p-1.5 rounded hover:bg-white/10 text-teal-200" title={collapsed ? 'Expand' : 'Collapse'}>
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
        <nav className="flex-1 py-3">
          {!collapsed && <div className="px-4 pb-1 text-[10px] uppercase tracking-wider text-teal-400/70">Pages</div>}
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button key={item.id} onClick={() => setPage(item.id)} title={item.label}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${active ? 'bg-teal-800/70 text-white border-l-2 border-teal-300' : 'text-teal-100/80 hover:bg-white/5 border-l-2 border-transparent'}`}>
                <Icon size={17} className="shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
        {!collapsed && (
          <div className="p-3 border-t border-white/10 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-teal-400/70 px-1 pb-1">Export</div>
            <ExportBtn icon={Download} label="JSON (full project)" onClick={exportJSON} />
            <ExportBtn icon={FileSpreadsheet} label="Excel workbook" onClick={exportExcel} />
            <ExportBtn icon={FileText} label="Word report" onClick={exportWord} />
            <ExportBtn icon={Printer} label="Print / Save PDF" onClick={printReport} />
          </div>
        )}
      </aside>

      {/* Main */}
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-3 flex items-center gap-4 print:hidden">
          <h1 className="text-lg font-semibold text-slate-900">{NAV.find((x) => x.id === page)?.label}</h1>
          <div className="ml-auto flex items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-500">
              <span className="hidden sm:inline">Code basis</span>
              <select value={version} onChange={(e) => setP('necbVersion', e.target.value)}
                className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 font-medium outline-none focus:border-teal-500">
                {svc.versions.map((vv) => <option key={vv} value={vv}>{vv}</option>)}
              </select>
            </label>
            {zone && <span className="px-2 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200 font-medium">Climate Zone {zone}</span>}
            <span className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
              <CheckCircle2 size={13} /> Saved this session
            </span>
          </div>
        </header>

        <div className={page === 'report' ? 'p-6 w-full print:p-0' : 'p-6 max-w-6xl w-full mx-auto'}>
          {page === 'project' && <ProjectPage project={project} setP={setP} setProject={setProject} zone={zone} svc={svc} />}
          {page === 'areas'   && <AreasPage spaces={spaces} setSpaces={setSpaces} project={project} setP={setP} svc={svc} />}
          {page === 'loads'   && <LoadsPage spaces={spaces} computed={computedLoads} adjust={adjust} setAdjust={setAdjust} svc={svc} />}
          {page === 'library' && <LibraryManagerPage db={db} setDb={setDb} svc={svc} version={version} download={download} />}
          {page === 'report'  && <ReportPage project={project} spaces={spaces} computed={computedLoads} zone={zone} onPrint={() => window.print()} onWord={exportWord} />}
        </div>
      </main>
    </div>
  );
}

/* =========================================================================
   Loads computation
   ========================================================================= */
function applyMode(base, cfg) {
  if (!cfg || cfg.mode === 'default' || cfg.val === '' || cfg.val == null) return base;
  const v = n(cfg.val);
  if (v == null) return base;
  if (cfg.mode === 'percent') return base * (1 + v / 100);
  if (cfg.mode === 'override') return v;
  return base;
}
function computeLoads(spaces, svc, adjust) {
  const rows = spaces
    .filter((s) => s.subcategory && n(s.area) != null)
    .map((s) => {
      const st = svc.getSpaceType(s.category, s.subcategory) || svc.findSub(s.subcategory) || {};
      const a = adjust[s.subcategory] || {};
      const area = n(s.area);
      const lpdBase = st.lpd || 0, epdBase = st.equipment_density || 0, occBase = st.occupancy_density || 0;
      const lpdProp = applyMode(lpdBase, a.lpd);
      const epdProp = applyMode(epdBase, a.epd);
      const occProp = applyMode(occBase, a.occ);
      return {
        id: s.id, name: s.subcategory, area,
        lpdBase, lpdProp, epdBase, epdProp, occBase, occProp,
        lightBase: lpdBase * area / 1000, lightProp: lpdProp * area / 1000,
        equipBase: epdBase * area / 1000, equipProp: epdProp * area / 1000,
        occCntBase: occBase ? area / occBase : 0,
        occCntProp: occProp ? area / occProp : 0,
      };
    });
  const sum = (f) => rows.reduce((t, r) => t + f(r), 0);
  const lightBase = sum((r) => r.lightBase), lightProp = sum((r) => r.lightProp);
  const equipBase = sum((r) => r.equipBase), equipProp = sum((r) => r.equipProp);
  const occBase = sum((r) => r.occCntBase), occProp = sum((r) => r.occCntProp);
  const totalArea = sum((r) => r.area);
  const summary = {
    lightBase, lightProp, lightRed: lightBase ? (lightBase - lightProp) / lightBase * 100 : null,
    equipBase, equipProp, equipRed: equipBase ? (equipBase - equipProp) / equipBase * 100 : null,
    occBase, occProp, totalArea,
    densBase: occBase ? totalArea / occBase : null,
    densProp: occProp ? totalArea / occProp : null,
  };
  return { rows, summary };
}

/* =========================================================================
   Reusable UI
   ========================================================================= */
function ExportBtn({ icon: Icon, label, onClick }) {
  return (
    <button onClick={onClick}
      className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-teal-100/90 hover:bg-white/10 transition-colors">
      <Icon size={14} /> {label}
    </button>
  );
}
function Card({ title, children, action, accent }) {
  return (
    <section className="bg-white rounded-lg border border-slate-200 mb-5 overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-100 flex items-center gap-3">
        {accent && <span className={`w-1.5 h-1.5 rounded-full ${accent}`} />}
        <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}
function Field({ label, value, onChange, type = 'text', options, placeholder, unit, hint, full }) {
  return (
    <label className={`block ${full ? 'sm:col-span-2' : ''}`}>
      <span className="block text-xs font-medium text-slate-600 mb-1">{label}{unit && <span className="text-slate-400 font-normal"> · {unit}</span>}</span>
      {options ? (
        <select value={value} onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 bg-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none">
          <option value="">Select…</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : type === 'textarea' ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={3}
          className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 bg-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none resize-y" />
      ) : (
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
          className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 bg-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none tabular-nums" />
      )}
      {hint && <span className="block text-[11px] text-slate-400 mt-1">{hint}</span>}
    </label>
  );
}
function Readout({ label, value, tone = 'teal' }) {
  const tones = {
    teal: 'bg-teal-50 border-teal-200 text-teal-900',
    amber: 'bg-amber-50 border-amber-200 text-amber-900',
    slate: 'bg-slate-50 border-slate-200 text-slate-800',
  };
  return (
    <div className={`rounded-md border px-3 py-2.5 ${tones[tone]}`}>
      <div className="text-[11px] uppercase tracking-wide opacity-70">{label}</div>
      <div className="text-lg font-semibold tabular-nums mt-0.5">{value}</div>
    </div>
  );
}

/* =========================================================================
   PAGE 1 — Project Information
   ========================================================================= */
function ProjectPage({ project, setP, setProject, zone, svc }) {
  const applyCity = (city) => {
    const c = svc.getClimate(city);
    setProject((p) => ({
      ...p, city,
      province: c?.province ?? p.province,
      hdd: c ? String(c.hdd18) : p.hdd,
      weatherFile: c?.weather_file ?? p.weatherFile,
    }));
  };
  return (
    <>
      <Card title="General project details" accent="bg-teal-500">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Project name" value={project.name} onChange={(v) => setP('name', v)} placeholder="e.g. Riverside Community Centre" />
          <Field label="Project number" value={project.number} onChange={(v) => setP('number', v)} placeholder="e.g. 2025-118" />
          <Field label="Client name" value={project.client} onChange={(v) => setP('client', v)} />
          <Field label="Consultant name" value={project.consultant} onChange={(v) => setP('consultant', v)} />
          <Field label="Energy modeller" value={project.modeller} onChange={(v) => setP('modeller', v)} />
        </div>
      </Card>

      <Card title="Building information" accent="bg-teal-500">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Building type" value={project.type} onChange={(v) => setP('type', v)} options={BUILDING_TYPES} />
          <Field label="Building sub-type" value={project.subType} onChange={(v) => setP('subType', v)} placeholder="e.g. Mid-rise MURB" />
          <Field label="City / town" value={project.city} onChange={applyCity} options={svc.cities()} hint="Selecting a city auto-fills province, HDD, zone and weather file" />
          <Field label="Province / territory" value={project.province} onChange={(v) => setP('province', v)} options={PROVINCES} />
        </div>
        <div className="grid sm:grid-cols-2 gap-4 mt-4">
          <Field label="Heating degree days" unit="HDD 18 °C" type="number" value={project.hdd} onChange={(v) => setP('hdd', v)} placeholder="e.g. 5120" hint="From NECB Table C-1 or the weather file" />
          <Readout label="NECB climate zone · derived" value={zone ? `Zone ${zone}` : 'Enter HDD'} tone="amber" />
        </div>
      </Card>

      <Card title="Weather & metrics" accent="bg-teal-500">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Weather file" unit=".epw" value={project.weatherFile} onChange={(v) => setP('weatherFile', v)} placeholder="CAN_AB_Edmonton…CWEC2020.epw" full />
          <Field label="Gross floor area" unit="m²" type="number" value={project.gfa} onChange={(v) => setP('gfa', v)} placeholder="e.g. 4200" />
          <Field label="Conditioned floor area" unit="m²" type="number" value={project.cfa} onChange={(v) => setP('cfa', v)} placeholder="e.g. 3950" />
          <Field label="Number of floors" type="number" value={project.floors} onChange={(v) => setP('floors', v)} placeholder="e.g. 3" />
        </div>
      </Card>

      <Card title="Model information & notes" accent="bg-teal-500">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Software used" value={project.software} onChange={(v) => setP('software', v)} placeholder="e.g. IES-VE, EnergyPlus" />
          <Field label="NECB version" value={project.necbVersion} onChange={(v) => setP('necbVersion', v)} options={['NECB 2020', 'NECB 2017', 'NECB 2015', 'NECB 2011']} />
          <Field label="Notes" type="textarea" value={project.notes} onChange={(v) => setP('notes', v)} placeholder="Modelling assumptions, AHJ-adopted edition, exemptions…" full />
        </div>
      </Card>
    </>
  );
}

/* =========================================================================
   PAGE 2 — Building Area Breakdown
   ========================================================================= */
function AreasPage({ spaces, setSpaces, project, setP, svc }) {
  const fileRef = useRef(null);
  const totalArea = spaces.reduce((t, s) => t + (n(s.area) || 0), 0);
  const gfa = n(project.gfa);
  const diff = gfa != null ? totalArea - gfa : null;
  const mismatch = diff != null && Math.abs(diff) > 0.5;
  const cats = svc.categories();

  const update = (id, k, v) => setSpaces((rows) => rows.map((r) => {
    if (r.id !== id) return r;
    const next = { ...r, [k]: v };
    if (k === 'category') next.subcategory = svc.subcategories(v)[0] || '';
    return next;
  }));
  const addRow = () => setSpaces((r) => [...r, { id: uid(), category: cats[0] || 'Office', subcategory: svc.subcategories(cats[0])[0] || '', area: '', notes: '' }]);

  const applyTemplate = (name) => {
    const t = svc.templates()[name];
    if (!t) return;
    if ((spaces.length > 1 || spaces.some((s) => s.area !== '')) && !window.confirm(`Replace the current space list with the ${name} template?`)) return;
    const g = n(project.gfa);
    const rows = t.spaces.map(([cat, sub, share]) => ({
      id: uid(), category: cat, subcategory: sub,
      area: g != null ? String(Math.round(g * share)) : '',
      notes: `${Math.round(share * 100)}% of GFA (template)`,
    }));
    setSpaces(rows);
    if (t.building_type && setP) setP('type', t.building_type);
  };
  const dupRow = (id) => setSpaces((r) => { const i = r.findIndex((x) => x.id === id); const c = { ...r[i], id: uid() }; const copy = [...r]; copy.splice(i + 1, 0, c); return copy; });
  const delRow = (id) => setSpaces((r) => r.filter((x) => x.id !== id));

  const importExcel = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wb = XLSX.read(ev.target.result, { type: 'array' });
        const json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        const rows = json.map((r) => {
          const category = r.Category || r.category || 'Office';
          const subcategory = r.Subcategory || r.subcategory || svc.subcategories(category)[0] || '';
          return { id: uid(), category, subcategory, area: String(r.Area ?? r['Area (m2)'] ?? r.area ?? ''), notes: r.Notes || r.notes || '' };
        });
        if (rows.length) setSpaces(rows);
      } catch (err) { alert('Could not read that file. Expected columns: Category, Subcategory, Area, Notes.'); }
      e.target.value = '';
    };
    reader.readAsArrayBuffer(file);
  };
  const exportTemplate = () => {
    const wb = XLSX.utils.book_new();
    const rows = spaces.map((s) => ({ Category: s.category, Subcategory: s.subcategory, Area: n(s.area) ?? '', Notes: s.notes }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Category: 'Office', Subcategory: 'Open Office', Area: '', Notes: '' }]), 'Areas');
    XLSX.writeFile(wb, 'area-breakdown.xlsx');
  };

  // area by category for chart
  const byCategory = useMemo(() => {
    const m = {};
    spaces.forEach((s) => { const a = n(s.area) || 0; m[s.category] = (m[s.category] || 0) + a; });
    return Object.entries(m).filter(([, v]) => v > 0).map(([name, value]) => ({ name, value }));
  }, [spaces]);

  return (
    <>
      {mismatch && (
        <div className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 flex items-start gap-2 text-sm text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div>Area sum ({fmt(totalArea)} m²) doesn’t match the gross floor area on Page 1 ({fmt(gfa)} m²) — off by {fmt(Math.abs(diff))} m². Reconcile before generating loads.</div>
        </div>
      )}

      <Card title="Space categories"
        accent="bg-teal-500"
        action={
          <div className="flex items-center gap-2">
            <select onChange={(e) => { if (e.target.value) { applyTemplate(e.target.value); e.target.value = ''; } }} defaultValue=""
              className="text-xs px-2.5 py-1.5 rounded border border-amber-300 bg-amber-50 text-amber-800 focus:border-amber-500 outline-none">
              <option value="" disabled>Start from template…</option>
              {Object.keys(svc.templates()).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <button onClick={() => fileRef.current?.click()} className="text-xs inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 hover:bg-slate-50"><Upload size={13} /> Import Excel</button>
            <button onClick={exportTemplate} className="text-xs inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 hover:bg-slate-50"><Download size={13} /> Export Excel</button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={importExcel} className="hidden" />
          </div>
        }>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-3 font-medium">Category</th>
                <th className="py-2 pr-3 font-medium">Subcategory</th>
                <th className="py-2 pr-3 font-medium text-right">Area (m²)</th>
                <th className="py-2 pr-3 font-medium text-right">Share</th>
                <th className="py-2 pr-3 font-medium">Notes</th>
                <th className="py-2 w-px"></th>
              </tr>
            </thead>
            <tbody>
              {spaces.map((s) => {
                const area = n(s.area) || 0;
                const share = totalArea > 0 ? area / totalArea * 100 : 0;
                return (
                  <tr key={s.id} className="border-b border-slate-100 align-top">
                    <td className="py-2 pr-3">
                      <select value={s.category} onChange={(e) => update(s.id, 'category', e.target.value)}
                        className="w-full px-2 py-1.5 text-sm rounded border border-slate-300 bg-white focus:border-teal-500 outline-none">
                        {cats.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="py-2 pr-3">
                      <select value={s.subcategory} onChange={(e) => update(s.id, 'subcategory', e.target.value)}
                        className="w-full px-2 py-1.5 text-sm rounded border border-slate-300 bg-white focus:border-teal-500 outline-none">
                        {svc.subcategories(s.category).map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="py-2 pr-3">
                      <input type="number" value={s.area} onChange={(e) => update(s.id, 'area', e.target.value)}
                        className="w-28 px-2 py-1.5 text-sm rounded border border-slate-300 text-right tabular-nums focus:border-teal-500 outline-none" />
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{share ? pct(share) : '—'}</td>
                    <td className="py-2 pr-3">
                      <input value={s.notes} onChange={(e) => update(s.id, 'notes', e.target.value)}
                        className="w-full min-w-[8rem] px-2 py-1.5 text-sm rounded border border-slate-300 focus:border-teal-500 outline-none" />
                    </td>
                    <td className="py-2">
                      <div className="flex items-center gap-1">
                        <button onClick={() => dupRow(s.id)} title="Duplicate" className="p-1.5 rounded hover:bg-slate-100 text-slate-500"><Copy size={14} /></button>
                        <button onClick={() => delRow(s.id)} title="Delete" className="p-1.5 rounded hover:bg-rose-50 text-rose-500"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="font-medium">
                <td className="py-2.5 pr-3" colSpan={2}>Total</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{fmt(totalArea)}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{totalArea > 0 ? '100.0%' : '—'}</td>
                <td colSpan={2} className="py-2.5 text-xs text-slate-400 font-normal">
                  {gfa != null ? (mismatch ? `vs GFA ${fmt(gfa)} m²` : 'Matches GFA ✓') : 'Enter GFA on Page 1 to validate'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <button onClick={addRow} className="mt-3 inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-md border border-dashed border-teal-300 text-teal-700 hover:bg-teal-50">
          <Plus size={15} /> Add space
        </button>
      </Card>

      <Card title="Area distribution by category" accent="bg-amber-500">
        {byCategory.length ? (
          <div className="grid sm:grid-cols-2 gap-4 items-center">
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={byCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={(d) => d.name}>
                    {byCategory.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => `${fmt(v)} m²`} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5">
              {byCategory.map((c, i) => (
                <div key={c.name} className="flex items-center gap-2 text-sm">
                  <span className="w-3 h-3 rounded-sm" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                  <span className="flex-1">{c.name}</span>
                  <span className="tabular-nums text-slate-500">{fmt(c.value)} m²</span>
                  <span className="tabular-nums text-slate-400 w-14 text-right">{pct(c.value / totalArea * 100)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : <div className="text-sm text-slate-400">Enter areas to see the distribution.</div>}
      </Card>
    </>
  );
}

/* =========================================================================
   PAGE 3 — Internal Loads & Schedules
   ========================================================================= */
function LoadsPage({ spaces, computed, adjust, setAdjust, svc }) {
  const { rows, summary } = computed;
  const setAdj = (type, metric, patch) => setAdjust((a) => ({
    ...a, [type]: { ...a[type], [metric]: { ...(a[type]?.[metric] || { mode: 'default', val: '' }), ...patch } },
  }));

  if (!rows.length) {
    return <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
      Add spaces with areas on the Building Area Breakdown page — NECB defaults will generate here automatically.
    </div>;
  }

  const lpdChart = rows.map((r) => ({ name: r.name, Baseline: +r.lpdBase.toFixed(1), Proposed: +r.lpdProp.toFixed(1) }));
  const epdChart = rows.map((r) => ({ name: r.name, Baseline: +r.epdBase.toFixed(1), Proposed: +r.epdProp.toFixed(1) }));
  const lightPie = rows.filter((r) => r.lightProp > 0).map((r) => ({ name: r.name, value: +r.lightProp.toFixed(2) }));

  return (
    <>
      <div className="mb-5 rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-start gap-2 text-xs text-slate-500">
        <Info size={14} className="mt-0.5 shrink-0 text-teal-600" />
        <div>Baseline (amber) auto-fills from the NECB library by space type. For each metric, choose <b>Default</b>, a <b>% adjustment</b> (e.g. −20), or a <b>direct override</b> to set the proposed (teal) value.</div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <Kpi label="Lighting · baseline" value={`${fmt(summary.lightBase)} kW`} tone="amber" />
        <Kpi label="Lighting · proposed" value={`${fmt(summary.lightProp)} kW`} sub={summary.lightRed != null ? `${pct(summary.lightRed)} reduction` : ''} tone="teal" />
        <Kpi label="Equipment · baseline" value={`${fmt(summary.equipBase)} kW`} tone="amber" />
        <Kpi label="Equipment · proposed" value={`${fmt(summary.equipProp)} kW`} sub={summary.equipRed != null ? `${pct(summary.equipRed)} reduction` : ''} tone="teal" />
      </div>

      {/* Comparison + adjustment table */}
      <Card title="Baseline vs proposed by space type" accent="bg-teal-500">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-3 font-medium">Space type</th>
                <th className="py-2 pr-3 font-medium text-right">Area</th>
                <th className="py-2 pr-3 font-medium" colSpan={2}>LPD (W/m²)</th>
                <th className="py-2 pr-3 font-medium" colSpan={2}>EPD (W/m²)</th>
                <th className="py-2 pr-3 font-medium" colSpan={2}>Occupancy (m²/person)</th>
              </tr>
              <tr className="text-left text-[11px] text-slate-400 border-b border-slate-200">
                <th></th><th></th>
                <th className="py-1 pr-3 font-normal text-amber-700">base</th><th className="py-1 pr-3 font-normal text-teal-700">proposed</th>
                <th className="py-1 pr-3 font-normal text-amber-700">base</th><th className="py-1 pr-3 font-normal text-teal-700">proposed</th>
                <th className="py-1 pr-3 font-normal text-amber-700">base</th><th className="py-1 pr-3 font-normal text-teal-700">proposed</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3 font-medium text-slate-700">{r.name}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{fmt(r.area)}</td>
                  <MetricCells base={r.lpdBase} prop={r.lpdProp} cfg={adjust[r.name]?.lpd} onMode={(m) => setAdj(r.name, 'lpd', { mode: m })} onVal={(v) => setAdj(r.name, 'lpd', { val: v })} />
                  <MetricCells base={r.epdBase} prop={r.epdProp} cfg={adjust[r.name]?.epd} onMode={(m) => setAdj(r.name, 'epd', { mode: m })} onVal={(v) => setAdj(r.name, 'epd', { val: v })} />
                  <MetricCells base={r.occBase} prop={r.occProp} cfg={adjust[r.name]?.occ} onMode={(m) => setAdj(r.name, 'occ', { mode: m })} onVal={(v) => setAdj(r.name, 'occ', { val: v })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <Card title="Baseline vs proposed LPD" accent="bg-teal-500">
          <ChartCompare data={lpdChart} unit="W/m²" />
        </Card>
        <Card title="Baseline vs proposed EPD" accent="bg-teal-500">
          <ChartCompare data={epdChart} unit="W/m²" />
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card title="Proposed lighting load by space type" accent="bg-amber-500">
          {lightPie.length ? (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={lightPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={(d) => d.name}>
                    {lightPie.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => `${fmt(v)} kW`} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="text-sm text-slate-400">No lighting load yet.</div>}
        </Card>
        <Card title="Occupancy summary" accent="bg-amber-500">
          <div className="grid grid-cols-2 gap-3">
            <Readout label="Total occupants · baseline" value={fmt(summary.occBase, 0)} tone="amber" />
            <Readout label="Total occupants · proposed" value={fmt(summary.occProp, 0)} tone="teal" />
            <Readout label="Avg density · baseline" value={summary.densBase ? `${fmt(summary.densBase)} m²/p` : '—'} tone="amber" />
            <Readout label="Avg density · proposed" value={summary.densProp ? `${fmt(summary.densProp)} m²/p` : '—'} tone="teal" />
          </div>
        </Card>
      </div>
    </>
  );
}

function MetricCells({ base, prop, cfg, onMode, onVal }) {
  const mode = cfg?.mode || 'default';
  return (
    <>
      <td className="py-2 pr-3 text-right tabular-nums text-amber-800">{fmt(base)}</td>
      <td className="py-2 pr-3">
        <div className="flex items-center gap-1.5 justify-end">
          <span className="tabular-nums font-medium text-teal-800 w-12 text-right">{fmt(prop)}</span>
          <select value={mode} onChange={(e) => onMode(e.target.value)}
            className="text-[11px] px-1 py-1 rounded border border-slate-300 bg-white outline-none focus:border-teal-500">
            <option value="default">Def</option>
            <option value="percent">±%</option>
            <option value="override">Set</option>
          </select>
          <input type="number" disabled={mode === 'default'} value={cfg?.val ?? ''} onChange={(e) => onVal(e.target.value)}
            placeholder={mode === 'percent' ? '-20' : mode === 'override' ? '8.5' : ''}
            className="w-16 px-1.5 py-1 text-xs rounded border border-slate-300 text-right tabular-nums outline-none focus:border-teal-500 disabled:bg-slate-50 disabled:text-slate-300" />
        </div>
      </td>
    </>
  );
}
function ChartCompare({ data, unit }) {
  return (
    <div style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 5, right: 10, bottom: 40, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#eef2f5" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" interval={0} height={50} />
          <YAxis tick={{ fontSize: 11 }} label={{ value: unit, angle: -90, position: 'insideLeft', fontSize: 11, fill: '#94a3b8' }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Baseline" fill={CHART_AMBER} radius={[2, 2, 0, 0]} />
          <Bar dataKey="Proposed" fill={CHART_TEAL} radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
function Kpi({ label, value, sub, tone }) {
  const ring = tone === 'teal' ? 'border-teal-200' : 'border-amber-200';
  const dot = tone === 'teal' ? 'bg-teal-500' : 'bg-amber-500';
  return (
    <div className={`rounded-lg border bg-white p-4 ${ring}`}>
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-500">
        <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />{label}
      </div>
      <div className="text-2xl font-semibold tabular-nums text-slate-900 mt-1">{value}</div>
      {sub && <div className="text-xs text-emerald-600 font-medium mt-0.5">{sub}</div>}
    </div>
  );
}

/* =========================================================================
   PAGE 4 — NECB Library Manager
   ========================================================================= */
const LIB_TABS = [
  { id: 'space_types', label: 'Space types' },
  { id: 'climate_zones', label: 'Climate' },
  { id: 'ventilation', label: 'Ventilation' },
  { id: 'envelope', label: 'Envelope' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'dhw', label: 'DHW' },
  { id: 'schedules', label: 'Schedules' },
  { id: 'templates', label: 'Templates' },
];
function LibNum({ value, onChange, w = 'w-20' }) {
  return <input type="number" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
    className={`${w} px-2 py-1 text-sm rounded border border-slate-300 text-right tabular-nums focus:border-teal-500 outline-none`} />;
}
function LibTxt({ value, onChange, w = 'w-32' }) {
  return <input value={value ?? ''} onChange={(e) => onChange(e.target.value)}
    className={`${w} px-2 py-1 text-sm rounded border border-slate-300 focus:border-teal-500 outline-none`} />;
}
function LH({ children, right }) {
  return <th className={`py-2 pr-3 font-medium ${right ? 'text-right' : 'text-left'}`}>{children}</th>;
}
function DelBtn({ onClick }) {
  return <button onClick={onClick} className="p-1.5 rounded hover:bg-rose-50 text-rose-500"><Trash2 size={14} /></button>;
}

function LibraryManagerPage({ db, setDb, svc, version, download }) {
  const [tab, setTab] = useState('space_types');
  const [ver, setVer] = useState(version);
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState('');
  const [draftCat, setDraftCat] = useState('');
  const fileRef = useRef(null);
  const deep = (o) => JSON.parse(JSON.stringify(o));
  const mutate = (fn) => setDb((d) => { const c = deep(d); fn(c); return c; });
  const match = (s) => !q.trim() || String(s).toLowerCase().includes(q.trim().toLowerCase());

  const versioned = tab !== 'templates';
  const hasSlice = !versioned || (db[tab] && db[tab][ver]);
  const slice = versioned ? (db[tab]?.[ver] || {}) : db.templates;

  const cloneSlice = () => mutate((c) => { c[tab][ver] = deep(c[tab][db.meta.default] || {}); });
  const exportFile = () => {
    const payload = versioned ? { [ver]: db[tab][ver] } : db.templates;
    download(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${tab}.json`);
  };
  const exportAll = () => download(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }), 'necb-library.json');
  const importFile = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        mutate((c) => {
          if (!versioned) { c.templates = parsed; return; }
          c[tab] = c[tab] || {};
          c[tab][ver] = parsed[ver] || parsed;
        });
      } catch { alert('Invalid JSON file.'); }
      e.target.value = '';
    };
    r.readAsText(f);
  };

  const addEntry = () => {
    const name = draft.trim();
    if (tab === 'space_types') {
      const cat = draftCat || svc.categories()[0];
      if (!cat || !name) return;
      mutate((c) => { c.space_types[ver] = c.space_types[ver] || {}; c.space_types[ver][cat] = c.space_types[ver][cat] || {}; c.space_types[ver][cat][name] = { lpd: 0, lpd_source: 'custom', occupancy_density: 0, equipment_density: 0, ventilation_ref: 'office' }; });
    } else if (!name) { return; }
    else if (tab === 'climate_zones') mutate((c) => { c.climate_zones[ver][name] = { province: '', zone: '', hdd18: 0, cdd18: 0, weather_file: '' }; });
    else if (tab === 'ventilation') mutate((c) => { c.ventilation[ver][name] = { oa_per_person: 0, oa_per_area: 0, exhaust_per_area: 0 }; });
    else if (tab === 'envelope') mutate((c) => { c.envelope[ver][name] = { wall_u: 0, roof_u: 0, floor_u: 0, fenestration_u: 0, door_u: 0, fdwr_max: 0.40 }; });
    else if (tab === 'lighting') mutate((c) => { c.lighting[ver].building_area_method[name] = 0; });
    else if (tab === 'dhw') mutate((c) => { c.dhw[ver][name] = { per_person: 0, supply_temp_c: 55 }; });
    setDraft(''); setDraftCat('');
  };

  // ---- per-tab tables ----
  const renderTable = () => {
    if (tab === 'space_types') {
      const rows = [];
      Object.entries(slice).forEach(([cat, subs]) => Object.entries(subs).forEach(([sub, st]) => { if (match(cat) || match(sub)) rows.push([cat, sub, st]); }));
      const set = (cat, sub, f, v) => mutate((c) => { c.space_types[ver][cat][sub][f] = v; });
      const del = (cat, sub) => mutate((c) => { delete c.space_types[ver][cat][sub]; if (!Object.keys(c.space_types[ver][cat]).length) delete c.space_types[ver][cat]; });
      return (
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500 border-b border-slate-200"><LH>Category</LH><LH>Subcategory</LH><LH>Source</LH><LH right>LPD</LH><LH right>Occ m²/p</LH><LH right>EPD</LH><LH>Vent ref</LH><th /></tr></thead>
          <tbody>
            {rows.map(([cat, sub, st]) => (
              <tr key={cat + sub} className="border-b border-slate-100">
                <td className="py-1.5 pr-3 text-slate-500">{cat}</td>
                <td className="py-1.5 pr-3 font-medium text-slate-700">{sub}</td>
                <td className="py-1.5 pr-3"><LibTxt w="w-24" value={st.lpd_source} onChange={(v) => set(cat, sub, 'lpd_source', v)} /></td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={st.lpd} onChange={(v) => set(cat, sub, 'lpd', v)} /></td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={st.occupancy_density} onChange={(v) => set(cat, sub, 'occupancy_density', v)} /></td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={st.equipment_density} onChange={(v) => set(cat, sub, 'equipment_density', v)} /></td>
                <td className="py-1.5 pr-3">
                  <select value={st.ventilation_ref} onChange={(e) => set(cat, sub, 'ventilation_ref', e.target.value)} className="px-2 py-1 text-sm rounded border border-slate-300 bg-white focus:border-teal-500 outline-none">
                    {Object.keys(db.ventilation[ver] || {}).map((r) => <option key={r}>{r}</option>)}
                  </select>
                </td>
                <td className="py-1.5"><DelBtn onClick={() => del(cat, sub)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    if (tab === 'climate_zones') {
      const set = (city, f, v) => mutate((c) => { c.climate_zones[ver][city][f] = v; });
      return (
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500 border-b border-slate-200"><LH>City</LH><LH>Prov.</LH><LH>Zone</LH><LH right>HDD18</LH><LH right>CDD18</LH><LH>Weather file</LH><th /></tr></thead>
          <tbody>
            {Object.entries(slice).filter(([city]) => match(city)).map(([city, z]) => (
              <tr key={city} className="border-b border-slate-100">
                <td className="py-1.5 pr-3 font-medium text-slate-700">{city}</td>
                <td className="py-1.5 pr-3"><LibTxt w="w-14" value={z.province} onChange={(v) => set(city, 'province', v)} /></td>
                <td className="py-1.5 pr-3"><LibTxt w="w-14" value={z.zone} onChange={(v) => set(city, 'zone', v)} /></td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={z.hdd18} onChange={(v) => set(city, 'hdd18', v)} /></td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={z.cdd18} onChange={(v) => set(city, 'cdd18', v)} /></td>
                <td className="py-1.5 pr-3"><LibTxt w="w-72" value={z.weather_file} onChange={(v) => set(city, 'weather_file', v)} /></td>
                <td className="py-1.5"><DelBtn onClick={() => mutate((c) => { delete c.climate_zones[ver][city]; })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    if (tab === 'ventilation') {
      const set = (ref, f, v) => mutate((c) => { c.ventilation[ver][ref][f] = v; });
      return (
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500 border-b border-slate-200"><LH>Reference</LH><LH right>OA / person (L/s)</LH><LH right>OA / area (L/s·m²)</LH><LH right>Exhaust / area</LH><th /></tr></thead>
          <tbody>
            {Object.entries(slice).filter(([ref]) => match(ref)).map(([ref, vt]) => (
              <tr key={ref} className="border-b border-slate-100">
                <td className="py-1.5 pr-3 font-medium text-slate-700">{ref}</td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={vt.oa_per_person} onChange={(v) => set(ref, 'oa_per_person', v)} /></td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={vt.oa_per_area} onChange={(v) => set(ref, 'oa_per_area', v)} /></td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={vt.exhaust_per_area} onChange={(v) => set(ref, 'exhaust_per_area', v)} /></td>
                <td className="py-1.5"><DelBtn onClick={() => mutate((c) => { delete c.ventilation[ver][ref]; })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    if (tab === 'envelope') {
      const set = (z, f, v) => mutate((c) => { c.envelope[ver][z][f] = v; });
      return (
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500 border-b border-slate-200"><LH>Zone</LH><LH right>Wall U</LH><LH right>Roof U</LH><LH right>Floor U</LH><LH right>Fen. U</LH><LH right>Door U</LH><LH right>FDWR max</LH><th /></tr></thead>
          <tbody>
            {Object.entries(slice).filter(([z]) => match(z)).map(([z, e]) => (
              <tr key={z} className="border-b border-slate-100">
                <td className="py-1.5 pr-3 font-medium text-slate-700">{z}</td>
                {['wall_u', 'roof_u', 'floor_u', 'fenestration_u', 'door_u', 'fdwr_max'].map((f) => (
                  <td key={f} className="py-1.5 pr-3 text-right"><LibNum w="w-16" value={e[f]} onChange={(v) => set(z, f, v)} /></td>
                ))}
                <td className="py-1.5"><DelBtn onClick={() => mutate((c) => { delete c.envelope[ver][z]; })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    if (tab === 'lighting') {
      const bam = slice.building_area_method || {};
      const setBam = (k, v) => mutate((c) => { c.lighting[ver].building_area_method[k] = v; });
      return (
        <div className="space-y-5">
          <div>
            <div className="text-xs font-medium text-slate-500 mb-2">Building-area-method LPD (W/m²)</div>
            <table className="w-full text-sm">
              <tbody>
                {Object.entries(bam).filter(([k]) => match(k)).map(([k, v]) => (
                  <tr key={k} className="border-b border-slate-100">
                    <td className="py-1.5 pr-3 font-medium text-slate-700">{k}</td>
                    <td className="py-1.5 pr-3 text-right"><LibNum value={v} onChange={(nv) => setBam(k, nv)} /></td>
                    <td className="py-1.5"><DelBtn onClick={() => mutate((c) => { delete c.lighting[ver].building_area_method[k]; })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 mb-2">Exterior allowances (reference)</div>
            <table className="w-full text-sm">
              <tbody>
                {Object.entries(slice.exterior || {}).filter(([k]) => match(k)).map(([k, v]) => (
                  <tr key={k} className="border-b border-slate-100">
                    <td className="py-1.5 pr-3 text-slate-700">{k}</td>
                    <td className="py-1.5 pr-3"><LibTxt w="w-40" value={v} onChange={(nv) => mutate((c) => { c.lighting[ver].exterior[k] = nv; })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }
    if (tab === 'dhw') {
      const set = (k, f, v) => mutate((c) => { c.dhw[ver][k][f] = v; });
      return (
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500 border-b border-slate-200"><LH>Building type</LH><LH right>L/person·day</LH><LH right>Supply °C</LH><th /></tr></thead>
          <tbody>
            {Object.entries(slice).filter(([k]) => match(k)).map(([k, d]) => (
              <tr key={k} className="border-b border-slate-100">
                <td className="py-1.5 pr-3 font-medium text-slate-700">{k}</td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={d.per_person} onChange={(v) => set(k, 'per_person', v)} /></td>
                <td className="py-1.5 pr-3 text-right"><LibNum value={d.supply_temp_c} onChange={(v) => set(k, 'supply_temp_c', v)} /></td>
                <td className="py-1.5"><DelBtn onClick={() => mutate((c) => { delete c.dhw[ver][k]; })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    if (tab === 'schedules') {
      return (
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-slate-500 border-b border-slate-200"><LH>Schedule ID</LH><LH>Type</LH></tr></thead>
          <tbody>
            {Object.entries(slice).filter(([k]) => match(k)).map(([k, t]) => (
              <tr key={k} className="border-b border-slate-100"><td className="py-1.5 pr-3 font-medium text-slate-700">{k}</td><td className="py-1.5 pr-3 text-slate-500">{t}</td></tr>
            ))}
          </tbody>
        </table>
      );
    }
    // templates (read-only)
    return (
      <div className="space-y-4">
        {Object.entries(slice).filter(([k]) => match(k)).map(([name, t]) => (
          <div key={name} className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between mb-1.5">
              <div className="font-medium text-slate-700">{name}</div>
              <div className="text-xs text-slate-400">{t.building_type}</div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {t.spaces.map(([cat, sub, share], i) => (
                <span key={i} className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">{sub} · {Math.round(share * 100)}%</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const showAdd = ['space_types', 'climate_zones', 'ventilation', 'envelope', 'lighting', 'dhw'].includes(tab);

  return (
    <>
      <div className="mb-5 rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-start gap-2 text-xs text-slate-500">
        <Info size={14} className="mt-0.5 shrink-0 text-teal-600" />
        <div>Every NECB default the app uses is read from this library through the service layer — nothing is hard-coded in the pages. Edits apply to the selected code edition; values tagged <b>necb2020</b>/<b>necb2017</b> are confirmed, <b>typical</b>/<b>custom</b> are editable modelling defaults to verify against the published tables.</div>
      </div>

      <Card title="NECB Library Manager" accent="bg-amber-500"
        action={
          <div className="flex items-center gap-2">
            <select value={ver} onChange={(e) => setVer(e.target.value)} className="text-xs px-2 py-1.5 rounded border border-slate-300 bg-white focus:border-teal-500 outline-none">
              {svc.versions.map((vv) => <option key={vv}>{vv}</option>)}
            </select>
            <button onClick={() => fileRef.current?.click()} className="text-xs inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 hover:bg-slate-50"><Upload size={13} /> Import</button>
            <button onClick={exportFile} className="text-xs inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 hover:bg-slate-50"><Download size={13} /> Export file</button>
            <button onClick={exportAll} className="text-xs inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-teal-300 text-teal-700 hover:bg-teal-50"><Download size={13} /> Export all</button>
            <input ref={fileRef} type="file" accept=".json" onChange={importFile} className="hidden" />
          </div>
        }>
        {/* tab bar */}
        <div className="flex flex-wrap gap-1 mb-3 border-b border-slate-200 pb-2">
          {LIB_TABS.map((t) => (
            <button key={t.id} onClick={() => { setTab(t.id); setQ(''); }}
              className={`text-xs px-3 py-1.5 rounded-md ${tab === t.id ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{t.label}</button>
          ))}
        </div>

        <div className="flex items-center justify-between mb-3 gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search entries…"
            className="px-3 py-1.5 text-sm rounded-md border border-slate-300 focus:border-teal-500 outline-none w-64" />
          <div className="text-xs text-slate-400">{versioned ? ver : 'all editions'}</div>
        </div>

        {!hasSlice ? (
          <div className="text-sm text-slate-500 py-8 text-center">
            No {tab.replace('_', ' ')} data for <b>{ver}</b> yet.
            <button onClick={cloneSlice} className="ml-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-teal-300 text-teal-700 hover:bg-teal-50 text-xs">
              <Copy size={13} /> Fork from {db.meta.default}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">{renderTable()}</div>
        )}

        {hasSlice && showAdd && (
          <div className="mt-4 flex items-center gap-2 flex-wrap">
            {tab === 'space_types' && (
              <select value={draftCat} onChange={(e) => setDraftCat(e.target.value)} className="px-2 py-2 text-sm rounded-md border border-slate-300 bg-white focus:border-teal-500 outline-none">
                <option value="">Category…</option>
                {Object.keys(slice).map((c) => <option key={c}>{c}</option>)}
              </select>
            )}
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="New entry name…"
              className="px-3 py-2 text-sm rounded-md border border-slate-300 focus:border-teal-500 outline-none" />
            <button onClick={addEntry} className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-md border border-dashed border-teal-300 text-teal-700 hover:bg-teal-50"><Plus size={15} /> Add entry</button>
          </div>
        )}
      </Card>
    </>
  );
}

/* =========================================================================
   Report — Word builder + on-screen / print page
   ========================================================================= */
function buildReportHTML(project, spaces, computed, zone) {
  const s = computed.summary;
  const date = new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  const esc = (x) => (x == null ? '' : String(x)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const totalArea = spaces.reduce((t, x) => t + (n(x.area) || 0), 0);
  const areaRows = spaces.filter((x) => n(x.area) != null && x.area !== '').map((x) => {
    const a = n(x.area) || 0;
    return `<tr><td>${esc(x.category)}</td><td>${esc(x.subcategory)}</td><td style="text-align:right">${fmt(a)}</td><td style="text-align:right">${totalArea ? pct(a / totalArea * 100) : '—'}</td></tr>`;
  }).join('');
  const loadRows = computed.rows.map((r) =>
    `<tr><td>${esc(r.name)}</td><td style="text-align:right">${fmt(r.area)}</td><td style="text-align:right">${fmt(r.lpdBase)}</td><td style="text-align:right">${fmt(r.lpdProp)}</td><td style="text-align:right">${fmt(r.epdBase)}</td><td style="text-align:right">${fmt(r.epdProp)}</td><td style="text-align:right">${fmt(r.occBase)}</td><td style="text-align:right">${fmt(r.occProp)}</td></tr>`).join('');
  const row = (k, v) => `<tr><td style="background:#f4f7f8;font-weight:600;width:38%">${esc(k)}</td><td>${esc(v) || '—'}</td></tr>`;
  return `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(project.name || 'Energy Model Report')}</title>
<style>
 body{font-family:Calibri,Arial,sans-serif;color:#1f2933;font-size:11pt;line-height:1.4}
 h1{color:#0b4f4a;font-size:22pt;margin:0 0 2pt}
 .sub{color:#5c6b7a;font-size:10pt;margin:0 0 18pt}
 h2{color:#0b4f4a;font-size:13pt;border-bottom:2px solid #0e7c75;padding-bottom:3pt;margin:20pt 0 8pt}
 table{border-collapse:collapse;width:100%;font-size:10pt;margin-bottom:6pt}
 th,td{border:1px solid #d7dee6;padding:5pt 7pt;text-align:left}
 thead th{background:#0e7c75;color:#fff;font-weight:600}
 .note{color:#5c6b7a;font-size:9pt;margin-top:6pt}
 .foot{color:#8896a4;font-size:8.5pt;border-top:1px solid #d7dee6;margin-top:24pt;padding-top:6pt}
</style></head><body>
<h1>${esc(project.name || 'Energy Model Report')}</h1>
<p class="sub">NECB Compliance Documentation &middot; ${esc(project.number || '')} &middot; ${date}</p>
<h2>1. Project particulars</h2>
<table>
${row('Client', project.client)}${row('Consultant', project.consultant)}${row('Energy modeller', project.modeller)}
${row('Building type', project.type)}${row('Building sub-type', project.subType)}
${row('Location', [project.city, project.province].filter(Boolean).join(', '))}
${row('Weather file', project.weatherFile)}${row('HDD (18 \u00b0C)', project.hdd)}
${row('NECB climate zone', zone ? 'Zone ' + zone : '')}
${row('Gross floor area', project.gfa ? fmt(n(project.gfa)) + ' m\u00b2' : '')}
${row('Conditioned floor area', project.cfa ? fmt(n(project.cfa)) + ' m\u00b2' : '')}
${row('Number of floors', project.floors)}${row('Software', project.software)}${row('Code edition', project.necbVersion)}
</table>
<h2>2. Building area breakdown</h2>
<table><thead><tr><th>Category</th><th>Subcategory</th><th style="text-align:right">Area (m\u00b2)</th><th style="text-align:right">Share</th></tr></thead>
<tbody>${areaRows || '<tr><td colspan="4">No spaces entered.</td></tr>'}
<tr><td colspan="2" style="font-weight:600">Total</td><td style="text-align:right;font-weight:600">${fmt(totalArea)}</td><td style="text-align:right;font-weight:600">${totalArea ? '100.0%' : '—'}</td></tr></tbody></table>
<h2>3. Internal loads — baseline vs proposed</h2>
<table><thead><tr><th>Space type</th><th style="text-align:right">Area</th><th style="text-align:right">LPD base</th><th style="text-align:right">LPD prop.</th><th style="text-align:right">EPD base</th><th style="text-align:right">EPD prop.</th><th style="text-align:right">Occ base</th><th style="text-align:right">Occ prop.</th></tr></thead>
<tbody>${loadRows || '<tr><td colspan="8">No loads generated.</td></tr>'}</tbody></table>
<p class="note">LPD &amp; EPD in W/m\u00b2; occupancy in m\u00b2/person.</p>
<h2>4. Load summary</h2>
<table><thead><tr><th>Metric</th><th style="text-align:right">Baseline</th><th style="text-align:right">Proposed</th><th style="text-align:right">Reduction</th></tr></thead><tbody>
<tr><td>Lighting load (kW)</td><td style="text-align:right">${fmt(s.lightBase)}</td><td style="text-align:right">${fmt(s.lightProp)}</td><td style="text-align:right">${pct(s.lightRed)}</td></tr>
<tr><td>Equipment load (kW)</td><td style="text-align:right">${fmt(s.equipBase)}</td><td style="text-align:right">${fmt(s.equipProp)}</td><td style="text-align:right">${pct(s.equipRed)}</td></tr>
<tr><td>Total occupants</td><td style="text-align:right">${fmt(s.occBase, 0)}</td><td style="text-align:right">${fmt(s.occProp, 0)}</td><td style="text-align:right">—</td></tr>
</tbody></table>
<h2>5. Methodology &amp; data sources</h2>
<p style="font-size:10pt">Baseline internal loads follow the National Energy Code of Canada for Buildings (NECB) 2020. Lighting power densities use the NECB 2020 space-by-space allowances where confirmed; remaining values are typical modelling defaults pending verification against NECB 2020 Table 4.2.1.6. Occupant and equipment power densities are typical modelling assumptions and are not prescribed NECB requirements. Proposed-case values reflect the design adjustments documented in Section 3.</p>
<p class="foot">Generated ${date} by the NECB 2020 Energy Modelling Reporter. Working deliverable — figures should be reviewed by the responsible energy modeller before issue.</p>
</body></html>`;
}

function Th({ children, right }) {
  return <th className={`px-3 py-1.5 border border-teal-700 font-semibold ${right ? 'text-right' : 'text-left'}`}>{children}</th>;
}
function Td({ children, right, colSpan, className = '' }) {
  return <td colSpan={colSpan} className={`px-3 py-1.5 border border-slate-200 ${right ? 'text-right tabular-nums' : ''} ${className}`}>{children}</td>;
}
function ReportSection({ idx, title, children }) {
  return (
    <section className="mt-7">
      <h2 className="text-base font-semibold text-teal-900 border-b-2 border-teal-600 pb-1 mb-3">{idx}. {title}</h2>
      {children}
    </section>
  );
}
function ReportPage({ project, spaces, computed, zone, onPrint, onWord }) {
  const s = computed.summary;
  const date = new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  const totalArea = spaces.reduce((t, x) => t + (n(x.area) || 0), 0);
  const areaRows = spaces.filter((x) => n(x.area) != null && x.area !== '');
  const particulars = [
    ['Client', project.client], ['Consultant', project.consultant], ['Energy modeller', project.modeller],
    ['Building type', project.type], ['Building sub-type', project.subType],
    ['Location', [project.city, project.province].filter(Boolean).join(', ')],
    ['Weather file', project.weatherFile], ['HDD (18 °C)', project.hdd],
    ['NECB climate zone', zone ? `Zone ${zone}` : ''],
    ['Gross floor area', project.gfa ? `${fmt(n(project.gfa))} m²` : ''],
    ['Conditioned floor area', project.cfa ? `${fmt(n(project.cfa))} m²` : ''],
    ['Number of floors', project.floors], ['Software', project.software], ['Code edition', project.necbVersion],
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-4 print:hidden">
        <div className="text-sm text-slate-500">Live preview — the print/PDF and Word exports use exactly this content.</div>
        <div className="flex items-center gap-2">
          <button onClick={onWord} className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-md border border-slate-300 hover:bg-slate-50"><FileText size={15} /> Word</button>
          <button onClick={onPrint} className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-md bg-teal-700 text-white hover:bg-teal-800"><Printer size={15} /> Print / Save PDF</button>
        </div>
      </div>

      <div className="report-sheet bg-white border border-slate-200 rounded-lg max-w-[820px] mx-auto p-10 shadow-sm text-slate-800 print:shadow-none print:border-0 print:rounded-none print:max-w-none print:mx-0 print:p-0">
        <h1 className="text-3xl font-bold text-teal-900 leading-tight">{project.name || 'Energy Model Report'}</h1>
        <p className="text-slate-500 text-sm mt-1 mb-2">NECB Compliance Documentation · {project.number || '—'} · {date}</p>

        <ReportSection idx="1" title="Project particulars">
          <table className="w-full text-sm border-collapse">
            <tbody>
              {particulars.map(([k, v], i) => (
                <tr key={i}>
                  <td className="bg-slate-50 font-medium text-slate-600 w-[38%] px-3 py-1.5 border border-slate-200">{k}</td>
                  <td className="px-3 py-1.5 border border-slate-200">{v || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ReportSection>

        <ReportSection idx="2" title="Building area breakdown">
          <table className="w-full text-sm border-collapse">
            <thead><tr className="bg-teal-700 text-white"><Th>Category</Th><Th>Subcategory</Th><Th right>Area (m²)</Th><Th right>Share</Th></tr></thead>
            <tbody>
              {areaRows.length ? areaRows.map((x) => {
                const a = n(x.area) || 0;
                return <tr key={x.id}><Td>{x.category}</Td><Td>{x.subcategory}</Td><Td right>{fmt(a)}</Td><Td right>{totalArea ? pct(a / totalArea * 100) : '—'}</Td></tr>;
              }) : <tr><Td colSpan={4}>No spaces entered.</Td></tr>}
              <tr className="font-semibold bg-slate-50"><Td colSpan={2}>Total</Td><Td right>{fmt(totalArea)}</Td><Td right>{totalArea ? '100.0%' : '—'}</Td></tr>
            </tbody>
          </table>
        </ReportSection>

        <ReportSection idx="3" title="Internal loads — baseline vs proposed">
          <table className="w-full text-xs border-collapse">
            <thead><tr className="bg-teal-700 text-white"><Th>Space type</Th><Th right>Area</Th><Th right>LPD base</Th><Th right>LPD prop.</Th><Th right>EPD base</Th><Th right>EPD prop.</Th><Th right>Occ base</Th><Th right>Occ prop.</Th></tr></thead>
            <tbody>
              {computed.rows.length ? computed.rows.map((r) => (
                <tr key={r.id}>
                  <Td>{r.name}</Td><Td right>{fmt(r.area)}</Td>
                  <Td right>{fmt(r.lpdBase)}</Td><Td right className="text-teal-700 font-medium">{fmt(r.lpdProp)}</Td>
                  <Td right>{fmt(r.epdBase)}</Td><Td right className="text-teal-700 font-medium">{fmt(r.epdProp)}</Td>
                  <Td right>{fmt(r.occBase)}</Td><Td right className="text-teal-700 font-medium">{fmt(r.occProp)}</Td>
                </tr>
              )) : <tr><Td colSpan={8}>No loads generated.</Td></tr>}
            </tbody>
          </table>
          <p className="text-xs text-slate-400 mt-1.5">LPD &amp; EPD in W/m²; occupancy in m²/person. Teal = proposed.</p>
        </ReportSection>

        <ReportSection idx="4" title="Load summary">
          <table className="w-full text-sm border-collapse">
            <thead><tr className="bg-teal-700 text-white"><Th>Metric</Th><Th right>Baseline</Th><Th right>Proposed</Th><Th right>Reduction</Th></tr></thead>
            <tbody>
              <tr><Td>Lighting load (kW)</Td><Td right>{fmt(s.lightBase)}</Td><Td right>{fmt(s.lightProp)}</Td><Td right className="text-emerald-700 font-medium">{pct(s.lightRed)}</Td></tr>
              <tr><Td>Equipment load (kW)</Td><Td right>{fmt(s.equipBase)}</Td><Td right>{fmt(s.equipProp)}</Td><Td right className="text-emerald-700 font-medium">{pct(s.equipRed)}</Td></tr>
              <tr><Td>Total occupants</Td><Td right>{fmt(s.occBase, 0)}</Td><Td right>{fmt(s.occProp, 0)}</Td><Td right>—</Td></tr>
            </tbody>
          </table>
        </ReportSection>

        <ReportSection idx="5" title="Methodology & data sources">
          <p className="text-sm text-slate-600 leading-relaxed">
            Baseline internal loads follow the National Energy Code of Canada for Buildings (NECB) 2020. Lighting power densities use the NECB 2020 space-by-space allowances where confirmed; remaining values are typical modelling defaults pending verification against NECB 2020 Table 4.2.1.6. Occupant and equipment power densities are typical modelling assumptions and are not prescribed NECB requirements. Proposed-case values reflect the design adjustments documented in Section 3.
          </p>
        </ReportSection>

        <p className="text-[11px] text-slate-400 border-t border-slate-200 mt-8 pt-3">
          Generated {date} by the NECB 2020 Energy Modelling Reporter. Working deliverable — review by the responsible energy modeller before issue.
        </p>
      </div>
    </div>
  );
}
