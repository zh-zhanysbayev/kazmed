/**
 * API кабинета персонала (проход 6.3): /api/staff/* (кроме auth/*, которые обслуживает staff-auth.ts).
 * Каждый запрос: подпись и срок сессионной куки, затем перепроверка в таблице staff (active = 1).
 * Изменяющие запросы (POST): Origin своего сайта и Content-Type: application/json, иначе 403.
 * Все запросы к базе с параметрами. Права у всех активных сотрудников одинаковые; role пока только хранится.
 * В журнал Worker не пишутся почты, контакты, имена, заметки.
 */
import { CHECK_LIMIT, CHECK_WINDOW_SECONDS, handlePhotosApi, PHOTO_LIMIT, PHOTO_WINDOW_SECONDS, STUDIO_LIMIT, STUDIO_WINDOW_SECONDS } from "./photo-intake-api";
import { hashIp } from "./request";
import { readSession, type StaffSession } from "./staff-auth";

export const PAGE_SIZE = 50;
export const MAX_STAFF_NOTE = 500;
export const STATUSES = ["new", "in_progress", "done", "rejected"] as const;
export type Status = (typeof STATUSES)[number];
/** Тот же алфавит, что у newPublicId() в worker/request.ts: 8 символов без 0, 1, I, O */
export const PUBLIC_ID_PATTERN = /^[2-9A-HJ-NP-Z]{8}$/;
const MAX_BODY_CHARS = 4_000;
const NOTE_START = 80;

export interface StaffDeps {
  isOwnSite: (request: Request, url: URL) => boolean;
  now?: () => number;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function fail(status: number, error: string, extra: Record<string, unknown> = {}): Response {
  return json({ ok: false, error, ...extra }, status);
}

function isStatus(value: unknown): value is Status {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Управляющие символы (кроме перевода строки) в заметку не попадают */
function clean(text: string): string {
  return text.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim();
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) return null;
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function parseContext(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

// ---------- список ----------

interface ListRow {
  id: number;
  public_id: string;
  created_at: string;
  status: Status;
  priority: number;
  contact_method: string;
  name: string | null;
  note: string | null;
}

/**
 * Порядок: сначала new, затем in_progress, затем остальные; внутри — priority (1 раньше 2), затем created_at:
 * старые раньше для new и in_progress, новые раньше для done и rejected.
 */
const LIST_ORDER = `
  ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,
           priority,
           CASE WHEN status IN ('new', 'in_progress') THEN created_at END ASC,
           CASE WHEN status IN ('done', 'rejected') THEN created_at END DESC,
           id`;

async function listRequests(env: Env, url: URL): Promise<Response> {
  const statusParam = url.searchParams.get("status") ?? "";
  if (statusParam !== "" && !isStatus(statusParam)) return fail(400, "invalid_status");
  const smokeParam = url.searchParams.get("include_smoke") ?? "0";
  if (smokeParam !== "0" && smokeParam !== "1") return fail(400, "invalid_include_smoke");
  const pageParam = url.searchParams.get("page") ?? "1";
  const page = /^\d{1,6}$/.test(pageParam) ? Number(pageParam) : 0;
  if (page < 1) return fail(400, "invalid_page");

  const where: string[] = [];
  const binds: unknown[] = [];
  if (statusParam !== "") {
    binds.push(statusParam);
    where.push(`status = ?${binds.length}`);
  }
  if (smokeParam === "0") where.push("source <> 'smoke'");
  const clause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const db = env.CLOUDFLARE_DB;
  const total = await db.prepare(`SELECT COUNT(*) AS n FROM requests ${clause}`).bind(...binds).first<{ n: number }>();
  const rows = (
    await db
      .prepare(
        `SELECT id, public_id, created_at, status, priority, contact_method, name, note FROM requests ${clause} ${LIST_ORDER}
         LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
      )
      .bind(...binds)
      .all<ListRow>()
  ).results;

  // Позиции страницы одним запросом; число позиций и сумму считает код
  const stats = new Map<number, { count: number; total: number }>();
  if (rows.length > 0) {
    const marks = rows.map((_, index) => `?${index + 1}`).join(", ");
    const items = (
      await db
        .prepare(`SELECT request_id, qty, unit_price_kzt FROM request_items WHERE request_id IN (${marks})`)
        .bind(...rows.map((row) => row.id))
        .all<{ request_id: number; qty: number; unit_price_kzt: number }>()
    ).results;
    for (const item of items) {
      const entry = stats.get(item.request_id) ?? { count: 0, total: 0 };
      entry.count += 1;
      entry.total += item.qty * item.unit_price_kzt;
      stats.set(item.request_id, entry);
    }
  }

  const count = total?.n ?? 0;
  return json({
    ok: true,
    page,
    page_size: PAGE_SIZE,
    total: count,
    has_more: page * PAGE_SIZE < count,
    // Контакт в списке не отдаётся: он только в карточке
    requests: rows.map((row) => {
      const stat = stats.get(row.id) ?? { count: 0, total: 0 };
      const note = row.note ?? "";
      return {
        public_id: row.public_id,
        created_at: row.created_at,
        status: row.status,
        priority: row.priority,
        contact_method: row.contact_method,
        name: row.name,
        items_count: stat.count,
        total_kzt: stat.total,
        note_start: note.slice(0, NOTE_START),
        note_truncated: note.length > NOTE_START,
      };
    }),
  });
}

// ---------- карточка ----------

async function getRequest(env: Env, publicId: string): Promise<Response> {
  const db = env.CLOUDFLARE_DB;
  const row = await db
    .prepare(
      `SELECT id, public_id, created_at, status, priority, source, contact_method, contact_value, name, lang, currency,
              note, context, consent_at, consent_version
       FROM requests WHERE public_id = ?1`,
    )
    .bind(publicId)
    .first<Record<string, unknown> & { id: number; context: string | null }>();
  if (!row) return fail(404, "not_found");

  const [items, events] = await db.batch<Record<string, unknown>>([
    db
      .prepare("SELECT product_id, name_snapshot, qty, unit_price_kzt FROM request_items WHERE request_id = ?1 ORDER BY id")
      .bind(row.id),
    db.prepare("SELECT at, actor, type, note FROM request_events WHERE request_id = ?1 ORDER BY id").bind(row.id),
  ]);
  const lines = items.results.map((item) => ({
    product_id: item.product_id as string,
    name: item.name_snapshot as string,
    qty: item.qty as number,
    unit_price_kzt: item.unit_price_kzt as number,
    line_total_kzt: (item.qty as number) * (item.unit_price_kzt as number),
  }));
  const { id: _id, context, ...visible } = row;
  void _id;
  return json({
    ok: true,
    request: { ...visible, context: parseContext(context) },
    items: lines,
    total_kzt: lines.reduce((sum, line) => sum + line.line_total_kzt, 0),
    events: events.results,
  });
}

// ---------- изменения ----------

async function changeStatus(request: Request, env: Env, publicId: string, member: StaffSession, nowMs: number): Promise<Response> {
  const body = await readJson(request);
  if (!body) return fail(400, "bad_json");
  if (!isStatus(body.status)) return fail(400, "invalid_status");
  const next = body.status;

  const db = env.CLOUDFLARE_DB;
  const current = await db.prepare("SELECT status FROM requests WHERE public_id = ?1").bind(publicId).first<{ status: Status }>();
  if (!current) return fail(404, "not_found");
  if (current.status === next) return fail(400, "same_status");

  // Событие и смена статуса одной транзакцией. Оба условия «status = старый»: при гонке (статус уже сменил другой сотрудник)
  // не пишется ни событие, ни смена, и ответ 409.
  const at = new Date(nowMs).toISOString();
  const results = await db.batch([
    db
      .prepare(
        `INSERT INTO request_events (request_id, at, actor, type, note)
         SELECT id, ?2, ?3, 'status_changed', ?4 FROM requests WHERE public_id = ?1 AND status = ?5`,
      )
      .bind(publicId, at, member.email, `${current.status} → ${next}`, current.status),
    db.prepare("UPDATE requests SET status = ?2 WHERE public_id = ?1 AND status = ?3").bind(publicId, next, current.status),
  ]);
  if ((results[1].meta.changes ?? 0) !== 1) return fail(409, "conflict");
  return json({ ok: true, status: next });
}

async function addNote(request: Request, env: Env, publicId: string, member: StaffSession, nowMs: number): Promise<Response> {
  const body = await readJson(request);
  if (!body) return fail(400, "bad_json");
  if (typeof body.note !== "string") return fail(400, "invalid_note");
  const text = clean(body.note);
  if (text === "" || text.length > MAX_STAFF_NOTE) return fail(400, "invalid_note");

  const result = await env.CLOUDFLARE_DB.prepare(
    `INSERT INTO request_events (request_id, at, actor, type, note)
     SELECT id, ?2, ?3, 'note', ?4 FROM requests WHERE public_id = ?1`,
  )
    .bind(publicId, new Date(nowMs).toISOString(), member.email, text)
    .run();
  if ((result.meta.changes ?? 0) !== 1) return fail(404, "not_found");
  return json({ ok: true });
}

// ---------- лимит частоты приёмов фото ----------

/** Не более limit событий за windowSeconds с одного хеша IP; метка (tag) разделяет счётчики: вход, форма запроса, приём фото, студия */
async function rateByTag(request: Request, env: Env, nowMs: number, tag: string, limit: number, windowSeconds: number): Promise<boolean> {
  const db = env.CLOUDFLARE_DB;
  const ipHash = await hashIp(`${tag}|${request.headers.get("CF-Connecting-IP") ?? "unknown"}`, env.IP_SALT);
  const windowStart = new Date(nowMs - windowSeconds * 1000).toISOString();
  const count = await db
    .prepare("SELECT COUNT(*) AS n FROM rate_events WHERE ip_hash = ?1 AND at > ?2")
    .bind(ipHash, windowStart)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= limit) return false;
  await db.batch([
    db.prepare("INSERT INTO rate_events (ip_hash, at) VALUES (?1, ?2)").bind(ipHash, new Date(nowMs).toISOString()),
    db.prepare("DELETE FROM rate_events WHERE at < ?1").bind(new Date(nowMs - 2 * 24 * 3600 * 1000).toISOString()),
  ]);
  return true;
}

/** Приём фото (fetch и upload): метка «photo|», PHOTO_LIMIT за PHOTO_WINDOW_SECONDS */
const photoRateAllowed = (request: Request, env: Env, nowMs: number): Promise<boolean> =>
  rateByTag(request, env, nowMs, "photo", PHOTO_LIMIT, PHOTO_WINDOW_SECONDS);

/** Студия (0.38): метка «studio|», свой счётчик, STUDIO_LIMIT за STUDIO_WINDOW_SECONDS */
const studioRateAllowed = (request: Request, env: Env, nowMs: number): Promise<boolean> =>
  rateByTag(request, env, nowMs, "studio", STUDIO_LIMIT, STUDIO_WINDOW_SECONDS);

/** Проверка картинки (0.39): метка «check|», свой счётчик, CHECK_LIMIT за CHECK_WINDOW_SECONDS */
const checkRateAllowed = (request: Request, env: Env, nowMs: number): Promise<boolean> =>
  rateByTag(request, env, nowMs, "check", CHECK_LIMIT, CHECK_WINDOW_SECONDS);

// ---------- маршрутизация ----------

export async function handleStaffApi(request: Request, env: Env, url: URL, deps: StaffDeps): Promise<Response> {
  const started = Date.now();
  const nowMs = (deps.now ?? Date.now)();
  let route = "unknown";
  const done = (response: Response): Response => {
    console.log(JSON.stringify({ event: "staff_api", route, status: response.status, ms: Date.now() - started }));
    return response;
  };

  if (!env.CLOUDFLARE_DB) return done(fail(503, "db_unavailable"));
  try {
    const member = await readSession(request, env, url, nowMs);
    if (!member) return done(fail(401, "unauthorized"));

    const parts = url.pathname.split("/").filter(Boolean); // api, staff, ...
    const [, , resource, publicId, action] = parts;

    if (resource === "photos") {
      route = "photos";
      return done(await handlePhotosApi(request, env, url, member, nowMs, { isOwnSite: deps.isOwnSite, rateAllowed: photoRateAllowed, generateRateAllowed: studioRateAllowed, checkRateAllowed }, parts));
    }
    if (resource === "me" && parts.length === 3) {
      route = "me";
      if (request.method !== "GET") return done(fail(405, "method_not_allowed"));
      return done(json({ ok: true, email: member.email, role: member.role }));
    }
    if (resource === "requests" && parts.length === 3) {
      route = "list";
      if (request.method !== "GET") return done(fail(405, "method_not_allowed"));
      return done(await listRequests(env, url));
    }
    if (resource === "requests" && parts.length === 4) {
      route = "card";
      if (request.method !== "GET") return done(fail(405, "method_not_allowed"));
      if (!PUBLIC_ID_PATTERN.test(publicId)) return done(fail(400, "invalid_id"));
      return done(await getRequest(env, publicId));
    }
    if (resource === "requests" && parts.length === 5 && (action === "status" || action === "note")) {
      route = action;
      if (request.method !== "POST") return done(fail(405, "method_not_allowed"));
      // Изменяющие запросы: свой сайт и JSON
      if (!deps.isOwnSite(request, url)) return done(fail(403, "forbidden_origin"));
      if (!(request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("application/json")) {
        return done(fail(403, "bad_content_type"));
      }
      if (!PUBLIC_ID_PATTERN.test(publicId)) return done(fail(400, "invalid_id"));
      return done(
        action === "status"
          ? await changeStatus(request, env, publicId, member, nowMs)
          : await addNote(request, env, publicId, member, nowMs),
      );
    }
    return done(fail(404, "not_found"));
  } catch (error) {
    // Текст ошибки базы может содержать значения: в журнал только тип
    console.log(
      JSON.stringify({ event: "staff_api", route, status: 503, errorType: error instanceof Error ? error.name.slice(0, 40) : typeof error }),
    );
    return fail(503, "db_unavailable");
  }
}
