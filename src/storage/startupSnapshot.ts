export const SCHEMA_VERSION = 3;
export const DEFAULT_THEME = "System" as const;
export const DEFAULT_HISTORY_LIMIT = 100;

export const ITEM_SELECT_SQL =
  "SELECT id, payee_id, payload, name, tags, fav, used, kind, url, city, position, provider_id, display_name FROM qr_entries LEFT JOIN qr_provider_overrides ON qr_provider_overrides.qr_id = qr_entries.id LEFT JOIN qr_name_overrides ON qr_name_overrides.qr_id = qr_entries.id";

export const PAYEE_SELECT_SQL =
  "SELECT id, manual_name, lookup_key, cached_name, name_override, category FROM payees LEFT JOIN payee_name_overrides ON payee_id = payees.id";

export const STARTUP_SNAPSHOT_QUERIES = {
  userVersion: "PRAGMA user_version",
  unhandledScanCount:
    "SELECT COUNT(DISTINCT payload) AS count FROM scan_history WHERE status = 'UNHANDLED'",
  reconcileSavedScans:
    "UPDATE scan_history SET status = 'SAVED', payee_id = (SELECT payee_id FROM qr_entries WHERE payload = scan_history.payload AND url IS NULL LIMIT 1) WHERE status = 'UNHANDLED' AND EXISTS (SELECT 1 FROM qr_entries WHERE payload = scan_history.payload AND url IS NULL)",
  theme: "SELECT value FROM library_settings WHERE key = 'theme' LIMIT 1",
  payees:
    `${PAYEE_SELECT_SQL} WHERE EXISTS (SELECT 1 FROM qr_entries q WHERE q.payee_id = payees.id AND q.url IS NULL) ORDER BY manual_name COLLATE NOCASE, id`,
  items: `${ITEM_SELECT_SQL} ORDER BY position, id`,
  history:
    "SELECT id, payload, timestamp, payee_id, status FROM scan_history ORDER BY (status = 'UNHANDLED') DESC, timestamp DESC, id DESC LIMIT ? OFFSET ?",
} as const;
