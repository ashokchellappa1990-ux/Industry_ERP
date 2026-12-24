/** Pulls the non-blocking `meta.warnings` string array a create/update response may carry - e.g.
 * a PAN holder category that doesn't match the declared Nature of Entity. Absent for a response
 * with nothing to flag, since the backend only ever sets `meta` when there's a warning to report. */
export function extractWarnings(meta: unknown): string[] {
  if (!meta || typeof meta !== 'object') return [];
  const warnings = (meta as { warnings?: unknown }).warnings;
  if (!Array.isArray(warnings)) return [];
  return warnings.filter((warning): warning is string => typeof warning === 'string');
}
