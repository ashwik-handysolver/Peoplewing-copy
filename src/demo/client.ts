// A stand-in for the Supabase client that reads and writes the demo database
// in ./db.ts. It covers the parts of the Supabase API this app uses: table
// queries, a few database functions, sign-in, file storage and (no-op) live
// channels. Nothing here talks to a server.
import { getFile, putFile, removeFile, Row, save, schema, table, uuid, withDefaults } from "./db";
import { DEMO_PASSWORD, demoAccounts } from "./seed";
import { rpc as runRpc } from "./rpc";

type Result = { data: any; error: any; count?: number | null; status: number; statusText: string };
type Filter = (row: Row) => boolean;

const DATE_RE = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;

function comparable(v: unknown): unknown {
  if (typeof v === "string" && DATE_RE.test(v) && v.length > 10) return Date.parse(v);
  return v;
}

function cmp(a: unknown, b: unknown): number {
  // Compare a timestamp with a date or another timestamp by time; else as values.
  if (typeof a === "string" && typeof b === "string" && DATE_RE.test(a) && DATE_RE.test(b) && (a.length > 10 || b.length > 10)) {
    const ta = Date.parse(a.length === 10 ? `${a}T00:00:00Z` : a);
    const tb = Date.parse(b.length === 10 ? `${b}T00:00:00Z` : b);
    return ta - tb;
  }
  if (typeof a === "number" || typeof b === "number") return Number(a) - Number(b);
  if (typeof a === "boolean" || typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b));
}

function eq(a: unknown, b: unknown): boolean {
  if (a === null || a === undefined) return b === null || b === undefined;
  if (typeof a === "boolean") return a === (b === true || b === "true");
  if (typeof a === "number") return a === Number(b);
  if (typeof a === "string" && typeof b === "string") return a === b || (DATE_RE.test(a) && DATE_RE.test(b) && cmp(a, b) === 0);
  return String(a) === String(b);
}

function likeToRegex(pattern: string, flags = "") {
  const esc = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
  return new RegExp(`^${esc}$`, flags);
}

function parseList(v: string): string[] {
  return v.replace(/^\(|\)$/g, "").split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
}

/** Filters written as PostgREST text, used by .or(), .not() and .filter(). */
function textFilter(column: string, op: string, value: string): Filter {
  const neg = op.startsWith("not.");
  const o = neg ? op.slice(4) : op;
  let f: Filter;
  switch (o) {
    case "eq": f = (r) => eq(r[column], value); break;
    case "neq": f = (r) => !eq(r[column], value); break;
    case "gt": f = (r) => r[column] != null && cmp(r[column], value) > 0; break;
    case "gte": f = (r) => r[column] != null && cmp(r[column], value) >= 0; break;
    case "lt": f = (r) => r[column] != null && cmp(r[column], value) < 0; break;
    case "lte": f = (r) => r[column] != null && cmp(r[column], value) <= 0; break;
    case "like": f = (r) => likeToRegex(value).test(String(r[column] ?? "")); break;
    case "ilike": f = (r) => likeToRegex(value, "i").test(String(r[column] ?? "")); break;
    case "is": f = (r) => (value === "null" ? r[column] == null : eq(r[column], value)); break;
    case "in": { const list = parseList(value); f = (r) => list.some((x) => eq(r[column], x)); break; }
    case "cs": { const list = parseList(value.replace(/^\{|\}$/g, "")); f = (r) => Array.isArray(r[column]) && list.every((x) => (r[column] as unknown[]).map(String).includes(x)); break; }
    default: f = () => true;
  }
  return neg ? (r) => !f(r) : f;
}

function orFilter(expr: string): Filter {
  const parts: string[] = [];
  let depth = 0, cur = "";
  for (const ch of expr) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
  }
  if (cur) parts.push(cur);
  const fs = parts.map((p) => {
    const and = /^and\((.*)\)$/.exec(p);
    if (and) { const inner = orFilterAll(and[1]); return inner; }
    const [col, ...rest] = p.split(".");
    const opAndVal = rest.join(".");
    const opMatch = /^(not\.)?([a-z]+)\.(.*)$/.exec(opAndVal);
    if (!opMatch) return () => true;
    return textFilter(col, (opMatch[1] ?? "") + opMatch[2], opMatch[3]);
  });
  return (r) => fs.some((f) => f(r));
}
function orFilterAll(expr: string): Filter {
  const parts = expr.split(",");
  const fs = parts.map((p) => orFilter(p));
  return (r) => fs.every((f) => f(r));
}

/* ------------------------------------------------------------ select ---- */

type Field = { kind: "all" } | { kind: "col"; name: string; alias: string } | { kind: "embed"; alias: string; table: string; hint?: string; fields: Field[]; inner: boolean };

function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function parseSelect(s: string): Field[] {
  return splitTop(s.replace(/\s+/g, " ")).map((part): Field => {
    if (part === "*") return { kind: "all" };
    const embed = /^(?:([a-z_0-9]+):)?([a-z_0-9]+)(?:!([a-z_0-9]+))?(!inner)?\s*\((.*)\)$/i.exec(part);
    if (embed) return { kind: "embed", alias: embed[1] ?? embed[2], table: embed[2], hint: embed[3], fields: parseSelect(embed[5]), inner: !!embed[4] };
    const col = /^(?:([a-z_0-9]+):)?([a-z_0-9]+)(?:::[a-z]+)?$/i.exec(part);
    if (col) return { kind: "col", name: col[2], alias: col[1] ?? col[2] };
    return { kind: "col", name: part, alias: part };
  });
}

function resolveEmbed(parentTable: string, row: Row, f: Extract<Field, { kind: "embed" }>): unknown {
  const child = f.table;
  // Parent row points at the child (many-to-one): parent.<x>_id -> child.id
  const rels = schema[parentTable]?.relationships ?? [];
  let rel = rels.find((r) => r.table === child && (!f.hint || r.fk === f.hint || r.column === f.hint));
  let fkCol = rel?.column;
  if (!fkCol) {
    const guesses = [f.hint, `${f.alias}_id`, `${child.replace(/s$/, "")}_id`, `${child}_id`].filter(Boolean) as string[];
    fkCol = guesses.find((g) => g in row);
  }
  if (fkCol) {
    const target = table(child).find((c) => eq(c[rel?.refColumn ?? "id"], row[fkCol!]));
    return target ? project(child, target, f.fields) : null;
  }
  // Child rows point at the parent (one-to-many).
  const back = (schema[child]?.relationships ?? []).find((r) => r.table === parentTable);
  const backCol = back?.column ?? `${parentTable.replace(/s$/, "")}_id`;
  return table(child).filter((c) => eq(c[backCol], row[back?.refColumn ?? "id"])).map((c) => project(child, c, f.fields));
}

function project(tableName: string, row: Row, fields: Field[]): Row {
  const out: Row = {};
  for (const f of fields) {
    if (f.kind === "all") Object.assign(out, structuredClone(row));
    else if (f.kind === "col") out[f.alias] = row[f.name] === undefined ? null : structuredClone(row[f.name]);
    else out[f.alias] = resolveEmbed(tableName, row, f);
  }
  return out;
}

/* ------------------------------------------------------- query builder -- */

function ok(data: unknown, count: number | null = null, status = 200): Result {
  return { data, error: null, count, status, statusText: "OK" };
}
function fail(message: string, code = "DEMO", status = 400): Result {
  return { data: null, error: { message, code, details: null, hint: null }, count: null, status, statusText: "Error" };
}

class Query implements PromiseLike<Result> {
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean; nullsFirst?: boolean; foreign?: string }[] = [];
  private lim: number | null = null;
  private from_: number | null = null;
  private to_: number | null = null;
  private mode: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: Row[] | Row | null = null;
  private columns = "*";
  private returning = false;
  private single_: "one" | "maybe" | null = null;
  private countMode: string | null = null;
  private head = false;
  private onConflict: string | null = null;
  private ignoreDuplicates = false;

  constructor(private tableName: string) {}

  select(columns = "*", opts?: { count?: string; head?: boolean }) {
    if (this.mode === "select") {
      this.columns = columns;
      this.countMode = opts?.count ?? null;
      this.head = !!opts?.head;
    } else {
      this.returning = true;
      this.columns = columns;
    }
    return this;
  }
  insert(values: Row | Row[]) { this.mode = "insert"; this.payload = values; return this; }
  upsert(values: Row | Row[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }) {
    this.mode = "upsert"; this.payload = values; this.onConflict = opts?.onConflict ?? null; this.ignoreDuplicates = !!opts?.ignoreDuplicates; return this;
  }
  update(values: Row) { this.mode = "update"; this.payload = values; return this; }
  delete() { this.mode = "delete"; return this; }

  eq(c: string, v: unknown) { this.filters.push((r) => eq(r[c], v)); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => !eq(r[c], v)); return this; }
  gt(c: string, v: unknown) { this.filters.push((r) => r[c] != null && cmp(r[c], v) > 0); return this; }
  gte(c: string, v: unknown) { this.filters.push((r) => r[c] != null && cmp(r[c], v) >= 0); return this; }
  lt(c: string, v: unknown) { this.filters.push((r) => r[c] != null && cmp(r[c], v) < 0); return this; }
  lte(c: string, v: unknown) { this.filters.push((r) => r[c] != null && cmp(r[c], v) <= 0); return this; }
  like(c: string, p: string) { this.filters.push((r) => likeToRegex(p).test(String(r[c] ?? ""))); return this; }
  ilike(c: string, p: string) { this.filters.push((r) => likeToRegex(p, "i").test(String(r[c] ?? ""))); return this; }
  is(c: string, v: unknown) { this.filters.push((r) => (v === null ? r[c] == null : eq(r[c], v))); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => (vs ?? []).some((v) => eq(r[c], v))); return this; }
  contains(c: string, v: unknown) {
    this.filters.push((r) => {
      const cur = r[c];
      if (Array.isArray(v)) return Array.isArray(cur) && v.every((x) => (cur as unknown[]).some((y) => eq(y, x)));
      if (v && typeof v === "object") return !!cur && Object.entries(v).every(([k, x]) => eq((cur as Row)[k], x));
      return false;
    });
    return this;
  }
  match(obj: Row) { for (const [k, v] of Object.entries(obj)) this.eq(k, v); return this; }
  not(c: string, op: string, v: unknown) {
    const val = Array.isArray(v) ? `(${v.join(",")})` : String(v);
    this.filters.push(textFilter(c, `not.${op}`, val));
    return this;
  }
  or(expr: string) { this.filters.push(orFilter(expr)); return this; }
  filter(c: string, op: string, v: unknown) { this.filters.push(textFilter(c, op, String(v))); return this; }
  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean; foreignTable?: string; referencedTable?: string }) {
    if (opts?.foreignTable || opts?.referencedTable) return this;
    this.orders.push({ col, asc: opts?.ascending !== false, nullsFirst: opts?.nullsFirst });
    return this;
  }
  limit(n: number) { this.lim = n; return this; }
  range(from: number, to: number) { this.from_ = from; this.to_ = to; return this; }
  single() { this.single_ = "one"; return this; }
  maybeSingle() { this.single_ = "maybe"; return this; }
  abortSignal() { return this; }
  throwOnError() { return this; }
  returns() { return this; }

  private matches(): Row[] {
    return table(this.tableName).filter((r) => this.filters.every((f) => f(r)));
  }

  private sortAndPage(rows: Row[]): Row[] {
    let out = rows;
    if (this.orders.length) {
      out = [...rows].sort((a, b) => {
        for (const o of this.orders) {
          const x = a[o.col], y = b[o.col];
          if (x == null || y == null) {
            if (x == null && y == null) continue;
            const nullsFirst = o.nullsFirst ?? !o.asc;
            return (x == null ? -1 : 1) * (nullsFirst ? 1 : -1);
          }
          const c = cmp(x, y);
          if (c !== 0) return o.asc ? c : -c;
        }
        return 0;
      });
    }
    if (this.from_ !== null && this.to_ !== null) out = out.slice(this.from_, this.to_ + 1);
    if (this.lim !== null) out = out.slice(0, this.lim);
    return out;
  }

  private shape(rows: Row[], count: number | null = null): Result {
    const fields = parseSelect(this.columns);
    const inner = fields.filter((f): f is Extract<Field, { kind: "embed" }> => f.kind === "embed" && f.inner);
    let projected = rows.map((r) => project(this.tableName, r, fields));
    if (inner.length) projected = projected.filter((p) => inner.every((f) => p[f.alias] != null && (!Array.isArray(p[f.alias]) || (p[f.alias] as unknown[]).length)));
    if (this.single_) {
      if (projected.length === 1) return ok(projected[0], count);
      if (projected.length === 0 && this.single_ === "maybe") return ok(null, count);
      return fail(projected.length ? "JSON object requested, multiple (or no) rows returned" : "JSON object requested, multiple (or no) rows returned", "PGRST116", 406);
    }
    return ok(projected, count);
  }

  private run(): Result {
    const rows = table(this.tableName);
    switch (this.mode) {
      case "select": {
        const all = this.matches();
        const count = this.countMode ? all.length : null;
        if (this.head) return ok(null, count);
        return this.shape(this.sortAndPage(all), count);
      }
      case "insert": {
        const list = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Row[];
        const added = list.map((v) => withDefaults(this.tableName, v));
        for (const r of added) {
          if (r.id != null && rows.some((x) => x.id === r.id)) return fail(`duplicate key value violates unique constraint "${this.tableName}_pkey"`, "23505", 409);
        }
        rows.push(...added);
        afterWrite(this.tableName, "insert", added);
        save();
        return this.returning ? this.shape(added) : ok(null, null, 201);
      }
      case "upsert": {
        const list = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Row[];
        const keys = (this.onConflict ?? "id").split(",").map((s) => s.trim());
        const changed: Row[] = [];
        for (const v of list) {
          const existing = rows.find((r) => keys.every((k) => v[k] !== undefined && eq(r[k], v[k])));
          if (existing) {
            if (!this.ignoreDuplicates) { Object.assign(existing, v); changed.push(existing); }
          } else {
            const r = withDefaults(this.tableName, v);
            rows.push(r);
            changed.push(r);
          }
        }
        afterWrite(this.tableName, "upsert", changed);
        save();
        return this.returning ? this.shape(changed) : ok(null, null, 201);
      }
      case "update": {
        const hit = this.matches();
        for (const r of hit) Object.assign(r, this.payload as Row);
        afterWrite(this.tableName, "update", hit);
        save();
        return this.returning ? this.shape(hit) : ok(null, null, 204);
      }
      case "delete": {
        const hit = this.matches();
        const keep = rows.filter((r) => !hit.includes(r));
        rows.length = 0;
        rows.push(...keep);
        afterWrite(this.tableName, "delete", hit);
        save();
        return this.returning ? this.shape(hit) : ok(null, null, 204);
      }
    }
  }

  then<A = Result, B = never>(onOk?: ((v: Result) => A | PromiseLike<A>) | null, onErr?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return new Promise<Result>((resolve) => {
      // A short pause like a real request, so loading states still render.
      setTimeout(() => {
        try {
          resolve(this.run());
        } catch (e) {
          resolve(fail((e as Error)?.message ?? String(e)));
        }
      }, 40);
    }).then(onOk, onErr);
  }
}

/* --------------------------------------------- side effects of writes ---- */

function notify(userId: unknown, title: string, message: string, type = "info", link: string | null = null) {
  if (!userId) return;
  table("notifications").push(withDefaults("notifications", { user_id: userId, title, message, type, link }));
}
function hrIds(): unknown[] {
  return table("user_roles").filter((r) => ["admin", "hr", "manager"].includes(String(r.role))).map((r) => r.user_id);
}
function nameOf(id: unknown) {
  return String(table("profiles").find((p) => p.id === id)?.full_name ?? "A team member");
}

/** The notifications the real database sends on these changes. */
function afterWrite(tableName: string, op: string, rows: Row[]) {
  if (tableName === "leave_requests" && op === "insert") {
    for (const r of rows) for (const hr of hrIds()) if (hr !== r.user_id) notify(hr, "New leave request", `${nameOf(r.user_id)} applied for ${r.leave_type} leave (${r.start_date} to ${r.end_date}).`, "info", "/hr/leave-requests");
  }
  if (tableName === "leave_requests" && op === "update") {
    for (const r of rows) if (r.status === "approved" || r.status === "rejected") notify(r.user_id, `Leave ${r.status}`, `Your ${r.leave_type} leave from ${r.start_date} to ${r.end_date} was ${r.status}.`, r.status === "approved" ? "success" : "warning", "/my-leaves");
  }
  if (tableName === "reimbursements" && op === "update") {
    for (const r of rows) if (r.status === "approved" || r.status === "rejected" || r.status === "paid") notify(r.user_id, `Reimbursement ${r.status}`, `Your claim "${r.title}" was ${r.status}.`, "info", "/reimbursements");
  }
  if (tableName === "goals" && op === "insert") {
    for (const r of rows) if (r.assignee_id && r.assignee_id !== r.created_by) notify(r.assignee_id, "New goal assigned", `"${r.title}" was assigned to you.`, "info", "/my-goals");
  }
}

/* --------------------------------------------------------------- auth ---- */

type Listener = (event: string, session: any) => void;
const listeners = new Set<Listener>();
let sessionKey = "sb-demo-auth-token";

export function setSessionKey(key: string) {
  sessionKey = key;
}

function readSession(): any {
  try {
    const raw = localStorage.getItem(sessionKey);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function makeSession(userId: string, email: string) {
  const profile = table("profiles").find((p) => p.id === userId);
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: `demo-${userId}`,
    refresh_token: `demo-refresh-${userId}`,
    token_type: "bearer",
    expires_in: 60 * 60 * 24 * 365,
    expires_at: now + 60 * 60 * 24 * 365,
    user: {
      id: userId,
      aud: "authenticated",
      role: "authenticated",
      email,
      email_confirmed_at: new Date().toISOString(),
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: { full_name: profile?.full_name ?? email },
      created_at: String(profile?.created_at ?? new Date().toISOString()),
    },
  };
}

function emit(event: string, session: any) {
  for (const l of listeners) setTimeout(() => l(event, session), 0);
}

export function currentUserId(): string | null {
  return readSession()?.user?.id ?? null;
}

const auth = {
  async getSession() {
    return { data: { session: readSession() }, error: null };
  },
  async getUser() {
    const s = readSession();
    return { data: { user: s?.user ?? null }, error: s ? null : { message: "Not signed in", status: 401 } };
  },
  onAuthStateChange(cb: Listener) {
    listeners.add(cb);
    setTimeout(() => cb("INITIAL_SESSION", readSession()), 0);
    return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
  },
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    const acct = demoAccounts().find((a) => a.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!acct || password !== DEMO_PASSWORD) {
      return { data: { user: null, session: null }, error: { message: "Invalid login credentials", status: 400, name: "AuthApiError" } };
    }
    const profile = table("profiles").find((p) => p.id === acct.id);
    if (profile && profile.is_active === false) {
      return { data: { user: null, session: null }, error: { message: "User is banned", status: 400, name: "AuthApiError" } };
    }
    const session = makeSession(acct.id, acct.email);
    localStorage.setItem(sessionKey, JSON.stringify(session));
    emit("SIGNED_IN", session);
    return { data: { user: session.user, session }, error: null };
  },
  async signUp() {
    return { data: { user: null, session: null }, error: { message: "Sign-up is turned off in the demo. Use one of the demo accounts.", status: 400 } };
  },
  async signOut() {
    localStorage.removeItem(sessionKey);
    emit("SIGNED_OUT", null);
    return { error: null };
  },
  async resetPasswordForEmail() {
    return { data: {}, error: null };
  },
  async updateUser(attrs: { data?: Row }) {
    const s = readSession();
    if (s && attrs?.data) {
      s.user.user_metadata = { ...s.user.user_metadata, ...attrs.data };
      localStorage.setItem(sessionKey, JSON.stringify(s));
      emit("USER_UPDATED", s);
    }
    return { data: { user: s?.user ?? null }, error: null };
  },
  async refreshSession() {
    return { data: { session: readSession(), user: readSession()?.user ?? null }, error: null };
  },
  startAutoRefresh() {},
  stopAutoRefresh() {},
};

/* ------------------------------------------------------------ storage ---- */

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

const storage = {
  from(bucket: string) {
    const key = (p: string) => `${bucket}/${p}`;
    return {
      async upload(path: string, file: Blob) {
        try {
          putFile(key(path), await fileToDataUrl(file));
          return { data: { path, fullPath: key(path) }, error: null };
        } catch (e) {
          return { data: null, error: { message: (e as Error).message } };
        }
      },
      getPublicUrl(path: string) {
        return { data: { publicUrl: getFile(key(path)) ?? "" } };
      },
      async createSignedUrl(path: string) {
        const url = getFile(key(path));
        return url ? { data: { signedUrl: url }, error: null } : { data: null, error: { message: "File not found in the demo" } };
      },
      async createSignedUrls(paths: string[]) {
        return { data: paths.map((p) => ({ path: p, signedUrl: getFile(key(p)) ?? null, error: null })), error: null };
      },
      async download(path: string) {
        const url = getFile(key(path));
        if (!url) return { data: null, error: { message: "File not found in the demo" } };
        return { data: await (await fetch(url)).blob(), error: null };
      },
      async remove(paths: string[]) {
        for (const p of paths) removeFile(key(p));
        return { data: paths.map((p) => ({ name: p })), error: null };
      },
      async list() {
        return { data: [], error: null };
      },
    };
  },
};

/* ------------------------------------------------- functions & realtime -- */

const functions = {
  async invoke(name: string) {
    if (name === "gcal-status") return { data: { connected: false }, error: null };
    return { data: null, error: { message: "This feature needs the online service and is turned off in the demo.", name: "FunctionsHttpError", context: null } };
  },
};

function channel(name: string) {
  const ch: any = {
    topic: name,
    state: "joined",
    on() { return ch; },
    subscribe(cb?: (status: string) => void) { if (cb) setTimeout(() => cb("SUBSCRIBED"), 0); return ch; },
    unsubscribe: async () => "ok",
    send: async () => "ok",
    track: async () => "ok",
    untrack: async () => "ok",
    presenceState: () => ({}),
  };
  return ch;
}

export const demoClient = {
  from: (t: string) => new Query(t),
  rpc: (fn: string, args?: Row) => runRpc(fn, args ?? {}),
  auth,
  storage,
  functions,
  channel,
  removeChannel: async () => "ok",
  removeAllChannels: async () => [],
  getChannels: () => [],
  realtime: { connect() {}, disconnect() {}, setAuth() {} },
};

export { uuid };
