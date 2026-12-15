// The demo database: a small set of tables kept in this browser's localStorage.
// On first run (or after "Reset demo data") it is filled from ./seed.ts, which
// dates everything around the current month.
import schemaJson from "./schema.json";
import { buildSeed } from "./seed";

type ColumnInfo = { nullable: boolean; json: boolean; array: boolean; default?: { v?: unknown; fn?: string } };
export type TableSchema = {
  columns: Record<string, ColumnInfo>;
  relationships: { fk: string; column: string; oneToOne: boolean; table: string; refColumn: string }[];
};
export const schema = schemaJson as unknown as Record<string, TableSchema>;

export type Row = Record<string, unknown>;
type Data = { version: number; seededFor: string; tables: Record<string, Row[]>; files: Record<string, string> };

const KEY = "peoplewing-demo-db";
const VERSION = 1;

export function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function monthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function fresh(): Data {
  return { version: VERSION, seededFor: monthKey(), tables: buildSeed(), files: {} };
}

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Data;
      // A new month gets new demo data, so the video always shows "this month".
      if (parsed.version === VERSION && parsed.seededFor === monthKey()) return parsed;
    }
  } catch {
    /* unreadable: start over */
  }
  const data = fresh();
  persist(data);
  return data;
}

function persist(d: Data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // Storage full (large uploads): keep working in memory for this visit.
  }
}

let data: Data | null = null;
const db = () => (data ??= load());

export function table(name: string): Row[] {
  const t = db().tables;
  return (t[name] ??= []);
}

export function save() {
  persist(db());
}

export function resetDemoData() {
  data = fresh();
  persist(data);
}

export function putFile(path: string, dataUrl: string) {
  db().files[path] = dataUrl;
  save();
}
export function getFile(path: string): string | undefined {
  return db().files[path];
}
export function removeFile(path: string) {
  delete db().files[path];
  save();
}

/** Fill in column defaults the way the real database would on insert. */
export function withDefaults(tableName: string, row: Row): Row {
  const out: Row = { ...row };
  const cols = schema[tableName]?.columns ?? {};
  for (const [name, info] of Object.entries(cols)) {
    if (out[name] !== undefined) continue;
    const d = info.default;
    if (d?.fn === "uuid") out[name] = uuid();
    else if (d?.fn === "now") out[name] = new Date().toISOString();
    else if (d?.fn === "today") out[name] = localDate(new Date());
    else if (d?.fn === "year") out[name] = new Date().getFullYear();
    else if (d && "v" in d) out[name] = structuredClone(d.v);
    else out[name] = null;
  }
  if (out.id === undefined || out.id === null) {
    if ("id" in cols || !Object.keys(cols).length) out.id = uuid();
  }
  return out;
}

export function localDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
