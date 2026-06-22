/**
 * Library validation
 * Lightweight runtime checks so a malformed JSON file fails loudly at startup
 * rather than producing silently wrong loads. Call validateLibrary() in index.ts.
 */
import type { NECBLibrary, CodeVersion } from './schema';
import { LIBRARY_FILES } from './schema';

export interface ValidationIssue { file: string; severity: 'error' | 'warning'; message: string; }

export function validateLibrary(lib: NECBLibrary): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (file: string, severity: 'error' | 'warning', message: string) =>
    issues.push({ file, severity, message });

  for (const name of LIBRARY_FILES) {
    const f = (lib as any)[name];
    if (!f) { add(name, 'error', 'File missing from library.'); continue; }
    if (!f.metadata) add(name, 'error', 'Missing metadata block.');
    if (!f.data || typeof f.data !== 'object') { add(name, 'error', 'Missing data block.'); continue; }
    const dv: CodeVersion | undefined = f.metadata?.default_version;
    if (dv && !f.data[dv]) add(name, 'error', `default_version "${dv}" has no data.`);
  }

  // Cross-file integrity: every schedule/ventilation reference must resolve.
  const st = lib.space_types?.data;
  if (st) {
    for (const [version, set] of Object.entries(st)) {
      const sched = lib.schedules?.data?.[version as CodeVersion] ?? {};
      const vent = lib.ventilation?.data?.[version as CodeVersion] ?? {};
      for (const [cat, subs] of Object.entries(set as any)) {
        for (const [sub, v] of Object.entries(subs as any)) {
          const sp: any = v;
          for (const key of ['occupancy_schedule', 'lighting_schedule', 'equipment_schedule'] as const) {
            if (sp[key] && !(sched as any)[sp[key]]) {
              add('space_types', 'warning', `${version} · ${cat}/${sub}: ${key} "${sp[key]}" not found in schedules.`);
            }
          }
          if (sp.ventilation_ref && !(vent as any)[sp.ventilation_ref]) {
            add('space_types', 'warning', `${version} · ${cat}/${sub}: ventilation_ref "${sp.ventilation_ref}" not found in ventilation.`);
          }
          for (const num of ['lpd', 'occupancy_density', 'equipment_density'] as const) {
            if (typeof sp[num] !== 'number' || sp[num] < 0) {
              add('space_types', 'error', `${version} · ${cat}/${sub}: ${num} must be a non-negative number.`);
            }
          }
        }
      }
    }
  }

  // Schedule shape: 24 fractions in [0,1].
  for (const [version, set] of Object.entries(lib.schedules?.data ?? {})) {
    for (const [id, s] of Object.entries(set as any)) {
      for (const day of ['weekday', 'weekend'] as const) {
        const arr = (s as any)[day];
        if (!Array.isArray(arr) || arr.length !== 24) {
          add('schedules', 'error', `${version} · ${id}.${day} must have 24 values.`);
        } else if (arr.some((x: number) => x < 0 || x > 1)) {
          add('schedules', 'warning', `${version} · ${id}.${day} has values outside 0-1.`);
        }
      }
    }
  }

  return issues;
}

export function assertLibraryValid(lib: NECBLibrary): void {
  const issues = validateLibrary(lib);
  const errors = issues.filter((i) => i.severity === 'error');
  if (issues.length) {
    // eslint-disable-next-line no-console
    console[errors.length ? 'error' : 'warn']('NECB library validation:', issues);
  }
  if (errors.length) {
    throw new Error(`NECB library failed validation with ${errors.length} error(s). See console for detail.`);
  }
}
