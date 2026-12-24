// Column visibility (and similar list-page preferences) persisted per list page, so a user's
// choice survives navigation, sidebar menu changes and logout/login - not just the current session.
export function readStoredColumnVisibility(storageKey: string, defaults: Record<string, boolean>): Record<string, boolean> {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return defaults;

  try {
    const stored = JSON.parse(raw) as Record<string, boolean>;
    return { ...defaults, ...stored };
  } catch {
    return defaults;
  }
}

export function writeStoredColumnVisibility(storageKey: string, visibility: Record<string, boolean>): void {
  localStorage.setItem(storageKey, JSON.stringify(visibility));
}
