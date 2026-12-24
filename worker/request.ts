/**
 * POST /api/request: запрос посетителя к персоналу сохраняется в базе D1 (привязка CLOUDFLARE_DB, база kazmed-db).
 * Запрос создаёт только форма (действие человека); модель запросов не создаёт.
 * Все проверки делает код. Цена и название товара берутся из каталога на сервере, из тела запроса не берутся.
 * После записи персоналу уходит короткое уведомление (Telegram и почта, worker/notify.ts) через deps.waitUntil;
 * сбой уведомления не меняет ответ посетителю. Итог отправки пишется в журнал событий (тип notify_stub).
 * Содержимое запроса и контакты в журнал Worker не пишутся.
 */
import { notifyNewRequest, type NotifyDeps } from "./notify";
import { isCurrency } from "../src/data/currency";
import { getProduct } from "../src/data/products";
import { resolveLineVariant } from "../src/data/lines";
import { catalogPrice } from "../src/data/order-rules";
import { DEFAULT_VARIANT_ID, getVariant } from "../src/data/variant-lookup";
import { lineKey } from "../src/data/variants";
import {
  CONSENT_VERSION,
  CONTACT_METHODS,
  MAX_CONTACT,
  MAX_CONTEXT_LENGTH,
  MAX_CONTEXT_QUESTIONS,
  MAX_ITEMS,
  MAX_NAME,
  MAX_NOTE,
  MAX_QTY,
  REQUEST_SOURCES,
  normalizeContact,
  type ContactMethod,
  type RequestSource,
} from "../src/lib/request-rules";

export { CONSENT_VERSION, MAX_ITEMS, MAX_QTY, MAX_NOTE, MAX_NAME, MAX_CONTEXT_QUESTIONS, MAX_CONTEXT_LENGTH };
export const IP_LIMIT = 3;
export const IP_WINDOW_SECONDS = 600;
export const DAILY_LIMIT = 200;
const MAX_BODY_CHARS = 20_000;

const LANGS = ["kk", "ru", "en"] as const;

export type RequestErrorCode =
  | "bad_json"
  | "too_large"
  | "required"
  | "invalid_value"
  | "too_long"
  | "consent_required"
  | "spam"
  | "unknown_product"
  | "unknown_variant"
  | "variant_required"
  | "demo_product"
  | "bad_qty"
  | "too_many_items";

interface Failure {
  error: RequestErrorCode;
  field: string;
}

interface ValidRequest {
  method: ContactMethod;
  contact: string;
  name: string | null;
  note: string | null;
  lang: (typeof LANGS)[number];
  currency: string;
  source: RequestSource;
  context: string | null;
  /**
   * `variantId` у каждой строки (V2а). В записи (колонка product_id таблицы request_items, схема не менялась) строка с вариантом,
   * отличным от default, хранится ключом `productId::variantId`, default просто `productId` (как до V2а); подпись варианта
   * на языке заявки добавлена в name после названия.
   */
  items: { productId: string; variantId: string; name: string; qty: number; price: number }[];
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Управляющие символы (кроме перевода строки в примечании) в запись не попадают */
function clean(text: string, keepNewlines = false): string {
  const pattern = keepNewlines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g;
  return text.replace(pattern, " ").trim();
}

/** Проверка тела запроса. Возвращает данные для записи или код ошибки и поле формы */
export function validateRequest(body: unknown): ValidRequest | Failure {
  const fail = (error: RequestErrorCode, field: string): Failure => ({ error, field });
  if (!isRecord(body)) return fail("bad_json", "body");

  // Скрытое поле-ловушка: человек его не видит и не заполняет
  if (body.website !== undefined && body.website !== null && body.website !== "") return fail("spam", "website");

  const method = CONTACT_METHODS.find((item) => item === body.contactMethod);
  if (!method) return fail("invalid_value", "contact_method");

  if (typeof body.contactValue !== "string" || body.contactValue.trim() === "") return fail("required", "contact_value");
  if (body.contactValue.length > MAX_CONTACT) return fail("too_long", "contact_value");
  const contact = normalizeContact(method, body.contactValue);
  if (contact === null) return fail("invalid_value", "contact_value");

  let name: string | null = null;
  if (body.name !== undefined && body.name !== null) {
    if (typeof body.name !== "string") return fail("invalid_value", "name");
    if (body.name.trim().length > MAX_NAME) return fail("too_long", "name");
    name = clean(body.name) || null;
  }
  let note: string | null = null;
  if (body.note !== undefined && body.note !== null) {
    if (typeof body.note !== "string") return fail("invalid_value", "note");
    if (body.note.trim().length > MAX_NOTE) return fail("too_long", "note");
    note = clean(body.note, true) || null;
  }

  if (body.consent !== true || body.consentVersion !== CONSENT_VERSION) return fail("consent_required", "consent");

  const lang = LANGS.find((item) => item === body.lang);
  if (!lang) return fail("invalid_value", "lang");
  if (!isCurrency(body.currency)) return fail("invalid_value", "currency");
  const source = REQUEST_SOURCES.find((item) => item === body.source);
  if (!source) return fail("invalid_value", "source");

  // До трёх последних вопросов посетителя; длинные обрезаются, пустые отбрасываются
  let context: string | null = null;
  if (Array.isArray(body.context)) {
    const questions = body.context
      .filter((item): item is string => typeof item === "string")
      .map((item) => clean(item, true).slice(0, MAX_CONTEXT_LENGTH))
      .filter((item) => item !== "")
      .slice(-MAX_CONTEXT_QUESTIONS);
    if (questions.length > 0) context = JSON.stringify(questions);
  }

  const rawItems = body.items === undefined || body.items === null ? [] : body.items;
  if (!Array.isArray(rawItems)) return fail("invalid_value", "items");
  if (rawItems.length > MAX_ITEMS) return fail("too_many_items", "items");
  const merged = new Map<string, { productId: string; variantId: string; qty: number }>();
  for (const raw of rawItems) {
    if (!isRecord(raw) || typeof raw.productId !== "string") return fail("invalid_value", "items");
    const product = getProduct(raw.productId);
    if (!product) return fail("unknown_product", "items");
    if (product.demoOnly) return fail("demo_product", "items");
    // Вариант: не прислан = default только у товара без явных вариантов (иначе variant_required); неизвестный = unknown_variant
    const resolved = resolveLineVariant(product.id, raw.variantId);
    if (!resolved.ok) return fail(resolved.error, "items");
    if (typeof raw.qty !== "number" || !Number.isInteger(raw.qty) || raw.qty < 1 || raw.qty > MAX_QTY) {
      return fail("bad_qty", "items");
    }
    // Одинаковый ключ строки (товар + вариант) суммируется; у default ключ прежний: id товара
    const key = resolved.variantId === DEFAULT_VARIANT_ID ? product.id : lineKey(product.id, resolved.variantId);
    const known = merged.get(key);
    const total = (known?.qty ?? 0) + raw.qty;
    if (total > MAX_QTY) return fail("bad_qty", "items");
    merged.set(key, { productId: product.id, variantId: resolved.variantId, qty: total });
  }
  // Название и цена только из каталога (название на русском: на нём работает персонал; подпись варианта на языке заявки)
  const items = [...merged.values()].map(({ productId, variantId, qty }) => {
    const product = getProduct(productId)!;
    const label = variantId === DEFAULT_VARIANT_ID ? undefined : getVariant(product, variantId)?.label?.[lang];
    return {
      productId,
      variantId,
      name: label ? `${product.name.ru} (${label})` : product.name.ru,
      qty,
      price: catalogPrice(productId, variantId) ?? product.price,
    };
  });

  return { method, contact, name, note, lang, currency: body.currency, source, context, items };
}

const ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** Номер запроса: 8 случайных символов (без похожих 0/O, 1/I) */
export function newPublicId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => ID_ALPHABET[byte % ID_ALPHABET.length]).join("");
}

/** SHA-256 от IP с солью из секрета IP_SALT (без секрета — без соли). Сам IP нигде не хранится */
export async function hashIp(ip: string, salt: string | undefined): Promise<string> {
  const data = new TextEncoder().encode(`${salt ?? ""}|${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readBody(request: Request): Promise<{ value: unknown } | { failure: Failure }> {
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { failure: { error: "bad_json", field: "body" } };
  }
  if (text.length > MAX_BODY_CHARS) return { failure: { error: "too_large", field: "body" } };
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return { failure: { error: "bad_json", field: "body" } };
  }
}

interface Deps {
  /** Та же проверка Origin, что у /api/consult */
  isOwnSite: (request: Request, url: URL) => boolean;
  /** ctx.waitUntil: отправка уведомлений после ответа. Без него уведомления не отправляются */
  waitUntil?: (promise: Promise<unknown>) => void;
  /** Подмена fetch и тайм-аута для проверок */
  notify?: NotifyDeps;
}

export async function handleStaffRequest(request: Request, env: Env, url: URL, deps: Deps): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (!deps.isOwnSite(request, url)) return json({ ok: false, error: "forbidden_origin" }, 403);

  const started = Date.now();
  const log = (status: number, extra: Record<string, unknown> = {}) =>
    console.log(JSON.stringify({ event: "staff_request", status, ms: Date.now() - started, ...extra }));

  const body = await readBody(request);
  const parsed = "failure" in body ? body.failure : validateRequest(body.value);
  if ("error" in parsed) {
    log(400, { code: parsed.error, field: parsed.field });
    return json({ ok: false, error: parsed.error, field: parsed.field }, 400);
  }

  const db = env.CLOUDFLARE_DB;
  if (!db) {
    log(503, { code: "db_unavailable" });
    return json({ ok: false, error: "db_unavailable" }, 503);
  }

  try {
    const now = new Date();
    const iso = now.toISOString();
    const ipHash = await hashIp(request.headers.get("CF-Connecting-IP") ?? "unknown", env.IP_SALT);

    // Частота: не больше 3 запросов с одного адреса за 10 минут и 200 в сутки на весь сайт.
    // Проверка и запись не в одной транзакции: при одновременных запросах возможен небольшой перелёт.
    const windowStart = new Date(now.getTime() - IP_WINDOW_SECONDS * 1000).toISOString();
    const dayStart = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
    const [perIp, perDay] = await db.batch<{ n: number }>([
      db.prepare("SELECT COUNT(*) AS n FROM rate_events WHERE ip_hash = ?1 AND at > ?2").bind(ipHash, windowStart),
      db.prepare("SELECT COUNT(*) AS n FROM rate_events WHERE at > ?1").bind(dayStart),
    ]);
    if ((perIp.results[0]?.n ?? 0) >= IP_LIMIT) {
      log(429, { code: "rate_limited" });
      return json({ ok: false, error: "rate_limited" }, 429, { "Retry-After": String(IP_WINDOW_SECONDS) });
    }
    if ((perDay.results[0]?.n ?? 0) >= DAILY_LIMIT) {
      log(429, { code: "daily_limit" });
      return json({ ok: false, error: "daily_limit" }, 429, { "Retry-After": "3600" });
    }

    const priority = parsed.method === "email" ? 2 : 1;
    let lastError: unknown;
    // Номер уникален в базе; при редком совпадении берётся другой
    for (let attempt = 0; attempt < 3; attempt++) {
      const publicId = newPublicId();
      const statements = [
        db
          .prepare(
            `INSERT INTO requests (public_id, created_at, status, contact_method, contact_value, name, lang, currency,
               note, context, consent_at, consent_version, priority, source)
             VALUES (?1, ?2, 'new', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?2, ?10, ?11, ?12)`,
          )
          .bind(
            publicId, iso, parsed.method, parsed.contact, parsed.name, parsed.lang, parsed.currency,
            parsed.note, parsed.context, CONSENT_VERSION, priority, parsed.source,
          ),
        ...parsed.items.map((item) =>
          db
            .prepare(
              `INSERT INTO request_items (request_id, product_id, name_snapshot, qty, unit_price_kzt)
               VALUES ((SELECT id FROM requests WHERE public_id = ?1), ?2, ?3, ?4, ?5)`,
            )
            .bind(publicId, item.variantId === DEFAULT_VARIANT_ID ? item.productId : lineKey(item.productId, item.variantId), item.name, item.qty, item.price),
        ),
        db
          .prepare(
            `INSERT INTO request_events (request_id, at, actor, type, note)
             VALUES ((SELECT id FROM requests WHERE public_id = ?1), ?2, 'system', 'created', NULL)`,
          )
          .bind(publicId, iso),
        db.prepare("INSERT INTO rate_events (ip_hash, at) VALUES (?1, ?2)").bind(ipHash, iso),
        // Старые записи счётчика не копятся
        db.prepare("DELETE FROM rate_events WHERE at < ?1").bind(new Date(now.getTime() - 2 * 24 * 3600 * 1000).toISOString()),
      ];
      try {
        await db.batch(statements);
        log(200, { source: parsed.source, method: parsed.method, items: parsed.items.length });
        // Уведомление не ждёт ответа посетителю; notifyNewRequest не бросает исключений
        deps.waitUntil?.(notifyNewRequest(env, publicId, url.origin, deps.notify));
        return json({ ok: true, public_id: publicId });
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  } catch (error) {
    // Текст ошибки базы может содержать значения запроса: в журнал только тип
    log(503, { code: "db_unavailable", errorType: error instanceof Error ? error.name.slice(0, 40) : typeof error });
    return json({ ok: false, error: "db_unavailable" }, 503);
  }
}
