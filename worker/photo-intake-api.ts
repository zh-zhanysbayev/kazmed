/**
 * Приём фото (проходы 0.36 и 0.37): API кабинета /api/staff/photos/* (только владелец) и публичные /api/photos, /api/photo/<id>.
 * Два пути приёма (fetch из pholab и upload файла с ПК) сходятся в одном месте: запись pending:<id>; дальше превью, confirm, revert, cancel общие.
 * Хранилище: KV PHOTOS_KV. Ключи и сроки:
 *   pending:<32 hex>        байты превью; метаданные {productId, type, size}; живёт 10 минут (expirationTtl 600)
 *   img:<productId>:<n>     байты версии n; метаданные {type, size}; хранится до 3 последних версий товара
 *   meta:<productId>        JSON {next, versions[], current}: current = действующая версия, null = виден файл из public/products
 *   index                   JSON {<productId>: <версия>} для публичного списка /api/photos
 * KV не атомарен: два владельца, подтверждающих замену одного товара одновременно, могли бы затереть запись друг друга (для одного владельца допустимо).
 * Ссылка выдачи pholab живёт только в теле запроса и в памяти: в KV, журнал, ответы и сообщения об ошибках не попадает.
 */
import {
  MAX_BYTES,
  PENDING_ID_PATTERN,
  EMPTY_META,
  addVersion,
  checkShareUrl,
  detectImageType,
  isProductId,
  newPendingId,
  parseMeta,
  previousVersion,
  readLimited,
  type ImageType,
  type PhotoMeta,
} from "./photo-intake";
import {
  CHECK_MAX_IMAGE_BYTES,
  CHECK_MAX_TOKENS,
  CHECK_MODEL,
  CHECK_NEURONS_ESTIMATE,
  CHECK_TEMPERATURE,
  STUDIO_DAILY_CAP,
  STUDIO_MODEL,
  STUDIO_NEURONS_ESTIMATE,
  STUDIO_OUTPUT_HEIGHT,
  STUDIO_OUTPUT_WIDTH,
  buildCheckPrompt,
  buildStudioPrompt,
  checkCheckRun,
  checkStudioRun,
  computeVerdict,
  cleanStudioNote,
  describeModelOutput,
  expectedCheckIds,
  extractCfCode,
  extractReplyText,
  hasStudioEdits,
  nextAttemptPrompt,
  normalizeCheckIds,
  normalizePresetIds,
  parseCheckAnswer,
  safeErrorName,
  sanitizeErrorMessage,
  studioBudgetAllows,
  studioBudgetKey,
  type CheckStage,
  type ModelOutputShape,
  type StudioStage,
} from "./studio-rules";
import { getProductForOwner } from "../src/data/access";
import type { StaffSession } from "./staff-auth";

export const OWNER_ROLE = "owner";
export const PENDING_TTL_SECONDS = 600;
export const FETCH_TIMEOUT_MS = 10_000;
/** Не больше 10 приёмов за 10 минут с одного адреса (счётчик rate_events с меткой «photo|») */
export const PHOTO_LIMIT = 10;
export const PHOTO_WINDOW_SECONDS = 600;
/** Студия (0.38): не больше 5 запусков за 10 минут с одного адреса (метка «studio|», счётчик отдельный от PHOTO_LIMIT) */
export const STUDIO_LIMIT = 5;
export const STUDIO_WINDOW_SECONDS = 600;
/** Проверка картинки (0.39): не больше 10 проверок за 10 минут с одного адреса (метка «check|», свой счётчик) */
export const CHECK_LIMIT = 10;
export const CHECK_WINDOW_SECONDS = 600;
/** Суточный счётчик нейронов студии живёт в KV дольше суток, потом удаляется сам */
const STUDIO_COUNTER_TTL_SECONDS = 2 * 24 * 3600;
const MAX_BODY_CHARS = 2_000;
/** Тип тела только у маршрута загрузки файла (0.37) */
export const UPLOAD_CONTENT_TYPE = "application/octet-stream";

export interface PhotoDeps {
  isOwnSite: (request: Request, url: URL) => boolean;
  /** Лимит частоты приёмов; true — можно продолжать */
  rateAllowed: (request: Request, env: Env, nowMs: number) => Promise<boolean>;
  /** Отдельный лимит запусков студии (0.38): не общий с приёмом фото; true — можно продолжать */
  generateRateAllowed: (request: Request, env: Env, nowMs: number) => Promise<boolean>;
  /** Отдельный лимит проверок (0.39); true — можно продолжать */
  checkRateAllowed: (request: Request, env: Env, nowMs: number) => Promise<boolean>;
}

const MESSAGES: Record<string, string> = {
  owner_only: "Менять фото может только владелец",
  bad_json: "Запрос не распознан",
  bad_link: "Это не ссылка из pholab. Вставьте ссылку, которую pholab показал после «Отдать сайту»",
  unknown_product: "Выберите товар из каталога",
  rate_limited: "Слишком много попыток. Подождите несколько минут",
  link_invalid: "Ссылка недействительна или устарела",
  fetch_failed: "Не удалось получить фото из pholab. Попробуйте ещё раз",
  too_large: "Файл больше 5 МБ",
  empty_file: "Файл пустой. Выберите фото ещё раз",
  bad_type: "Это не фото в формате JPEG, PNG или WebP",
  pending_gone: "Время превью вышло. Получите фото заново",
  product_mismatch: "Превью относится к другому товару. Получите фото заново",
  no_previous: "Предыдущей версии нет",
  invalid_target: "Неизвестное действие",
  invalid_id: "Неверный номер превью",
  storage_unavailable: "Хранилище фото сейчас недоступно",
  choose_edit: "Выберите правку или напишите свою",
  studio_limit: "На сегодня лимит студии исчерпан",
  no_source: "У этого товара нет фото, которое можно править",
  model_failed: "Модель сейчас недоступна. Попробуйте позже",
  bad_result: "Модель вернула не фото. Попробуйте ещё раз",
  result_too_large: "Модель вернула слишком большой файл. Попробуйте ещё раз",
  model_forbidden: "Запуск запрещён настройками студии",
  check_unreadable: "Модель ответила так, что ответ не разобрать. Попробуйте проверить ещё раз",
  check_too_large: "Картинка больше 4 МБ: проверка такой размер не принимает",
  forbidden_origin: "Запрос отклонён: чужой источник",
  bad_content_type: "Запрос отклонён: неверный формат",
  method_not_allowed: "Метод не разрешён",
  not_found: "Не найдено",
};

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function fail(status: number, error: string): Response {
  return json({ ok: false, error, message: MESSAGES[error] ?? error }, status);
}

/** Отказ студии (0.38.1): к ответу добавляется reason (только код этапа) и, если есть, числовой код Cloudflare; текста ошибки модели в ответе нет */
function failStage(status: number, error: string, reason: StudioStage | CheckStage, code: number | null = null): Response {
  const body: Record<string, unknown> = { ok: false, error, message: MESSAGES[error] ?? error, reason };
  if (code !== null) body.code = code;
  return json(body, status);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

interface PendingMeta {
  productId: string;
  type: ImageType;
  size: number;
}

function isImageType(value: unknown): value is ImageType {
  return value === "image/jpeg" || value === "image/png" || value === "image/webp";
}

function isPendingMeta(value: unknown): value is PendingMeta {
  return (
    isRecord(value) && typeof value.productId === "string" && isImageType(value.type) && typeof value.size === "number"
  );
}

// ---------- работа с KV ----------

const imgKey = (productId: string, n: number): string => `img:${productId}:${n}`;

async function readIndex(kv: KVNamespace): Promise<Record<string, number>> {
  const raw = await kv.get("index", "json");
  const result: Record<string, number> = {};
  if (isRecord(raw)) {
    for (const [key, value] of Object.entries(raw)) {
      if (isProductId(key) && typeof value === "number" && Number.isInteger(value) && value >= 1) result[key] = value;
    }
  }
  return result;
}

async function readMeta(kv: KVNamespace, productId: string): Promise<PhotoMeta> {
  return parseMeta(await kv.get(`meta:${productId}`, "json")) ?? { ...EMPTY_META, versions: [] };
}

// ---------- кабинет ----------

async function receivePhoto(request: Request, env: Env, nowMs: number, deps: PhotoDeps): Promise<Response> {
  const started = Date.now();
  const body = await readJson(request);
  if (!body) return fail(400, "bad_json");
  const check = checkShareUrl(body.url);
  if (!check.ok) return fail(400, "bad_link");
  const productId = body.productId;
  if (!isProductId(productId)) return fail(400, "unknown_product");
  if (!(await deps.rateAllowed(request, env, nowMs))) return fail(429, "rate_limited");

  let bytes: Uint8Array;
  try {
    // redirect: "manual": 3xx не выполняется; кук и заголовков авторизации нет
    const response = await fetch(check.url, { redirect: "manual", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined);
      return fail(422, "link_invalid");
    }
    const read = await readLimited(response.body, MAX_BYTES);
    if (!read.ok) return read.reason === "too_large" ? fail(413, "too_large") : fail(502, "fetch_failed");
    bytes = read.bytes;
  } catch {
    // Текст ошибки может содержать адрес: ни в ответ, ни в журнал
    return fail(502, "fetch_failed");
  }

  // Тип только по первым байтам, заголовку ответа pholab не верим
  const type = detectImageType(bytes);
  if (!type) return fail(415, "bad_type");

  const pendingId = newPendingId();
  const meta: PendingMeta = { productId, type, size: bytes.byteLength };
  await env.PHOTOS_KV.put(`pending:${pendingId}`, bytes, { expirationTtl: PENDING_TTL_SECONDS, metadata: meta });
  console.log(JSON.stringify({ event: "photo_fetch", source: "pholab", productId, size: meta.size, type, ms: Date.now() - started }));
  return json({ ok: true, pendingId, productId, type, size: meta.size });
}

/**
 * Загрузка файла с компьютера (0.37): POST /api/staff/photos/upload?productId=<id>, тело — сырые байты (Content-Type: application/octet-stream).
 * Размер ограничивается потоком (readLimited), Content-Length не используется; тип определяется по первым байтам, заголовок и расширение не важны.
 */
async function uploadPhoto(request: Request, env: Env, url: URL, nowMs: number, deps: PhotoDeps): Promise<Response> {
  const started = Date.now();
  const productId = url.searchParams.get("productId");
  if (!isProductId(productId)) return fail(400, "unknown_product");
  if (!(await deps.rateAllowed(request, env, nowMs))) return fail(429, "rate_limited");

  let bytes: Uint8Array;
  try {
    const read = await readLimited(request.body, MAX_BYTES);
    if (!read.ok) return read.reason === "too_large" ? fail(413, "too_large") : fail(400, "empty_file");
    bytes = read.bytes;
  } catch {
    return fail(400, "empty_file");
  }
  if (bytes.byteLength === 0) return fail(400, "empty_file");

  const type = detectImageType(bytes);
  if (!type) return fail(415, "bad_type");

  const pendingId = newPendingId();
  const meta: PendingMeta = { productId, type, size: bytes.byteLength };
  await env.PHOTOS_KV.put(`pending:${pendingId}`, bytes, { expirationTtl: PENDING_TTL_SECONDS, metadata: meta });
  console.log(JSON.stringify({ event: "photo_upload", productId, size: meta.size, type, ms: Date.now() - started }));
  return json({ ok: true, pendingId, productId, type, size: meta.size });
}

// ---------- студия (0.38) ----------

async function readStudioSpent(kv: KVNamespace, nowMs: number): Promise<number> {
  const raw = await kv.get(studioBudgetKey(nowMs));
  const n = raw === null ? 0 : Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

/** Текущее фото товара как источник для модели: заменённое из KV или исходный файл из статики (то же, что видит каталог) */
async function loadCurrentPhoto(env: Env, url: URL, productId: string): Promise<{ bytes: Uint8Array; type: ImageType } | null> {
  const meta = await readMeta(env.PHOTOS_KV, productId);
  if (meta.current !== null) {
    const found = await env.PHOTOS_KV.getWithMetadata<{ type?: unknown }>(imgKey(productId, meta.current), "arrayBuffer");
    if (found.value) {
      const bytes = new Uint8Array(found.value);
      const type = detectImageType(bytes);
      return type ? { bytes, type } : null;
    }
  }
  const path = getProductForOwner(productId)?.image;
  if (!path || !env.ASSETS) return null;
  const response = await env.ASSETS.fetch(new Request(new URL(path, url)));
  if (response.status !== 200) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  const read = await readLimited(response.body, MAX_BYTES);
  if (!read.ok) return null;
  const type = detectImageType(read.bytes);
  return type ? { bytes: read.bytes, type } : null;
}

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** GET /api/staff/photos/studio: сколько нейронов студии потрачено сегодня (по UTC) */
async function studioStatus(env: Env, nowMs: number): Promise<Response> {
  const spent = await readStudioSpent(env.PHOTOS_KV, nowMs);
  return json({ ok: true, spent, cap: STUDIO_DAILY_CAP, estimate: STUDIO_NEURONS_ESTIMATE });
}

/**
 * POST /api/staff/photos/generate (0.38): {productId, presets: [id], note?}. Результат модели ложится в тот же pending:<id>, что и
 * загрузка с ПК, и подтверждается существующим confirm. Сессия, Origin, Content-Type и роль owner уже проверены в handlePhotosApi.
 * Порядок: тело и товар и набор правок (лимит не тратят) -> лимит запусков -> суточный бюджет -> привязка AI -> источник -> сборка входа ->
 * бюджет списывается -> вызов модели (0.38.1: сбой до вызова бюджет не тратит; упавший сам вызов и всё после него тратят, консервативно).
 * Каждый отказ после проверок несёт код этапа reason (StudioStage) и пишется в журнал photo_generate_fail без почты, строки автора,
 * промпта и содержимого картинок. KV не атомарен: два запуска одновременно могут перебрать лимит на один запуск (для одного владельца допустимо).
 */
async function generatePhoto(request: Request, env: Env, url: URL, nowMs: number, deps: PhotoDeps): Promise<Response> {
  const started = Date.now();
  const body = await readJson(request);
  if (!body) return fail(400, "bad_json");
  const productId = body.productId;
  if (!isProductId(productId)) return fail(400, "unknown_product");
  if (!hasStudioEdits(body.presets, body.note)) return fail(400, "choose_edit");
  if (!(await deps.generateRateAllowed(request, env, nowMs))) return fail(429, "rate_limited");

  const kv = env.PHOTOS_KV;
  const spentBefore = await readStudioSpent(kv, nowMs);
  if (!studioBudgetAllows(spentBefore)) return fail(429, "studio_limit");
  if (!checkStudioRun(STUDIO_MODEL, STUDIO_NEURONS_ESTIMATE)) return fail(500, "model_forbidden");

  const presets = normalizePresetIds(body.presets);
  // Цепочка (0.39): строки исправления по проваленным вопросам прошлой попытки; промпт целиком собирает сервер, чужого текста в нём нет
  const prompt = nextAttemptPrompt(buildStudioPrompt(presets, body.note), normalizeCheckIds(body.fixIds));
  const note = cleanStudioNote(body.note);
  let inputBytes = 0;
  let neurons = 0;
  /** Журнал отказа: без почты, адреса, промпта, строки автора и содержимого картинок; сообщение ошибки сокращено и очищено */
  const logFail = (stage: StudioStage, extra: { error?: unknown; code?: number | null; output?: ModelOutputShape } = {}): void => {
    const entry: Record<string, unknown> = { event: "photo_generate_fail", productId, presets, stage, inputBytes, neurons, ms: Date.now() - started };
    if (extra.error !== undefined) {
      entry.errorName = safeErrorName(extra.error);
      const message = extra.error instanceof Error ? extra.error.message : "";
      entry.message = sanitizeErrorMessage(message, [prompt, note]);
    }
    if (extra.code != null) entry.code = extra.code;
    if (extra.output) entry.output = extra.output;
    console.log(JSON.stringify(entry));
  };

  if (!env.AI) {
    logFail("ai_binding");
    return failStage(503, "model_failed", "ai_binding");
  }

  let source: Awaited<ReturnType<typeof loadCurrentPhoto>>;
  try {
    source = await loadCurrentPhoto(env, url, productId);
  } catch (error) {
    logFail("source", { error });
    return failStage(503, "storage_unavailable", "source");
  }
  if (!source) {
    logFail("source");
    return failStage(422, "no_source", "source");
  }
  inputBytes = source.bytes.byteLength;

  // Вход собирается ДО списания бюджета: если он не собрался, модель не вызывалась и нейроны не тратятся
  let multipart: { body: ReadableStream<Uint8Array> | null; contentType: string };
  try {
    const form = new FormData();
    form.append("prompt", prompt);
    form.append("width", String(STUDIO_OUTPUT_WIDTH));
    form.append("height", String(STUDIO_OUTPUT_HEIGHT));
    form.append("input_image_0", new Blob([source.bytes], { type: source.type }), "photo");
    const encoded = new Response(form);
    multipart = { body: encoded.body, contentType: encoded.headers.get("content-type") ?? "" };
  } catch (error) {
    logFail("build_input", { error });
    return failStage(502, "model_failed", "build_input");
  }

  const spent = spentBefore + STUDIO_NEURONS_ESTIMATE;
  await kv.put(studioBudgetKey(nowMs), String(spent), { expirationTtl: STUDIO_COUNTER_TTL_SECONDS });
  neurons = STUDIO_NEURONS_ESTIMATE;

  let result: unknown;
  try {
    result = await env.AI.run(STUDIO_MODEL as keyof AiModels, { multipart } as never);
  } catch (error) {
    // Текст ошибки модели в ответ не попадает; в журнал только сокращённый и очищенный
    const code = extractCfCode(error);
    logFail("model_call", { error, code });
    return failStage(502, "model_failed", "model_call", code);
  }
  const output = describeModelOutput(result);
  const resultBase64 = (result as { image?: unknown } | null)?.image;
  if (typeof resultBase64 !== "string" || resultBase64 === "") {
    logFail("model_output_shape", { output });
    return failStage(502, "bad_result", "model_output_shape");
  }
  // Размер оценивается по длине base64 до разбора: 4 знака = 3 байта
  if (Math.floor((resultBase64.length * 3) / 4) > MAX_BYTES + 3) {
    logFail("size", { output });
    return failStage(502, "result_too_large", "size");
  }
  const bytes = base64ToBytes(resultBase64);
  if (!bytes || bytes.byteLength === 0) {
    logFail("decode", { output });
    return failStage(502, "bad_result", "decode");
  }
  if (bytes.byteLength > MAX_BYTES) {
    logFail("size", { output });
    return failStage(502, "result_too_large", "size");
  }
  // Тип только по первым байтам: ответу модели не верим
  const type = detectImageType(bytes);
  if (!type) {
    logFail("type", { output });
    return failStage(502, "bad_result", "type");
  }

  const pendingId = newPendingId();
  const meta: PendingMeta = { productId, type, size: bytes.byteLength };
  try {
    await kv.put(`pending:${pendingId}`, bytes, { expirationTtl: PENDING_TTL_SECONDS, metadata: meta });
  } catch (error) {
    // Результат оплачен, но не сохранён: владелец видит «хранилище недоступно», в журнале этап pending_write
    logFail("pending_write", { error });
    return failStage(503, "storage_unavailable", "pending_write");
  }
  // Без почты и без текста строки автора
  console.log(JSON.stringify({ event: "photo_generate", ok: true, productId, presets, neurons: STUDIO_NEURONS_ESTIMATE, size: meta.size, type, ms: Date.now() - started }));
  return json({ ok: true, pendingId, productId, type, size: meta.size, spent, left: Math.max(0, STUDIO_DAILY_CAP - spent) });
}

// ---------- проверка (0.39) ----------

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/**
 * POST /api/staff/photos/check (0.39): {productId, pendingId, presets?: [id]}. Модель зрения сравнивает новую картинку (pending) с текущим фото товара
 * по вопросам из CHECK_QUESTIONS; вердикт считает код (computeVerdict), а не модель. Сессия, Origin, Content-Type и роль owner уже проверены в handlePhotosApi.
 * Порядок: тело, товар, pendingId существует и принадлежит этому товару (лимит и бюджет не тратят) -> лимит проверок -> суточный бюджет (общий со студией)
 * -> привязка AI -> источник -> чтение pending -> размер -> сборка входа -> бюджет списывается -> вызов модели -> форма ответа -> разбор.
 * Порядок картинок в запросе фиксирован: исходная первой, новая второй. Журнал photo_check / photo_check_fail: без почты, адреса, строки автора,
 * промпта, содержимого картинок и текста ответа модели.
 */
async function checkPhoto(request: Request, env: Env, url: URL, nowMs: number, deps: PhotoDeps): Promise<Response> {
  const started = Date.now();
  const body = await readJson(request);
  if (!body) return fail(400, "bad_json");
  const productId = body.productId;
  if (!isProductId(productId)) return fail(400, "unknown_product");
  const pendingId = body.pendingId;
  if (typeof pendingId !== "string" || !PENDING_ID_PATTERN.test(pendingId)) return fail(400, "invalid_id");

  const kv = env.PHOTOS_KV;
  // Метаданные без чтения байтов: поток сразу закрывается
  const found = await kv.getWithMetadata<PendingMeta>(`pending:${pendingId}`, "stream");
  await (found.value as ReadableStream | null)?.cancel?.().catch(() => undefined);
  if (!found.value || !isPendingMeta(found.metadata)) return fail(404, "pending_gone");
  if (found.metadata.productId !== productId) return fail(400, "product_mismatch");

  const presets = normalizePresetIds(body.presets);
  if (!(await deps.checkRateAllowed(request, env, nowMs))) return fail(429, "rate_limited");

  const spentBefore = await readStudioSpent(kv, nowMs);
  if (!studioBudgetAllows(spentBefore, CHECK_NEURONS_ESTIMATE)) return fail(429, "studio_limit");
  if (!checkCheckRun(CHECK_MODEL, CHECK_NEURONS_ESTIMATE)) return fail(500, "model_forbidden");

  const expected = expectedCheckIds(presets);
  const prompt = buildCheckPrompt(expected);
  let inputBytes = 0;
  let neurons = 0;
  const logFail = (stage: CheckStage, extra: { error?: unknown; code?: number | null; output?: ModelOutputShape; contentLength?: number } = {}): void => {
    const entry: Record<string, unknown> = { event: "photo_check_fail", productId, presets, stage, inputBytes, neurons, ms: Date.now() - started };
    if (extra.error !== undefined) {
      entry.errorName = safeErrorName(extra.error);
      const message = extra.error instanceof Error ? extra.error.message : "";
      entry.message = sanitizeErrorMessage(message, [prompt]);
    }
    if (extra.code != null) entry.code = extra.code;
    if (extra.output) entry.output = extra.output;
    if (extra.contentLength !== undefined) entry.contentLength = extra.contentLength;
    console.log(JSON.stringify(entry));
  };

  if (!env.AI) {
    logFail("ai_binding");
    return failStage(503, "model_failed", "ai_binding");
  }

  let source: Awaited<ReturnType<typeof loadCurrentPhoto>>;
  try {
    source = await loadCurrentPhoto(env, url, productId);
  } catch (error) {
    logFail("source", { error });
    return failStage(503, "storage_unavailable", "source");
  }
  if (!source) {
    logFail("source");
    return failStage(422, "no_source", "source");
  }

  let fresh: Uint8Array | null = null;
  try {
    const read = await kv.get(`pending:${pendingId}`, "arrayBuffer");
    fresh = read ? new Uint8Array(read) : null;
  } catch (error) {
    logFail("pending_read", { error });
    return failStage(503, "storage_unavailable", "pending_read");
  }
  if (!fresh || fresh.byteLength === 0) {
    logFail("pending_read");
    return failStage(404, "pending_gone", "pending_read");
  }
  const freshType = detectImageType(fresh);
  if (!freshType) {
    logFail("pending_read");
    return failStage(422, "bad_type", "pending_read");
  }
  inputBytes = source.bytes.byteLength + fresh.byteLength;
  if (source.bytes.byteLength > CHECK_MAX_IMAGE_BYTES || fresh.byteLength > CHECK_MAX_IMAGE_BYTES) {
    logFail("check_input_too_large");
    return failStage(413, "check_too_large", "check_input_too_large");
  }

  // Вход собирается ДО списания бюджета: исходная картинка первой, новая второй (в тексте запроса «Image 1» и «Image 2»)
  let messages: unknown;
  try {
    messages = [
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: `data:${source.type};base64,${bytesToBase64(source.bytes)}`, detail: "auto" } },
          { type: "image_url", image_url: { url: `data:${freshType};base64,${bytesToBase64(fresh)}`, detail: "auto" } },
          { type: "text", text: prompt },
        ],
      },
    ];
  } catch (error) {
    logFail("build_input", { error });
    return failStage(502, "model_failed", "build_input");
  }

  const spent = spentBefore + CHECK_NEURONS_ESTIMATE;
  await kv.put(studioBudgetKey(nowMs), String(spent), { expirationTtl: STUDIO_COUNTER_TTL_SECONDS });
  neurons = CHECK_NEURONS_ESTIMATE;

  let reply: unknown;
  try {
    reply = await env.AI.run(CHECK_MODEL as keyof AiModels, {
      messages,
      temperature: CHECK_TEMPERATURE,
      max_tokens: CHECK_MAX_TOKENS,
      chat_template_kwargs: { enable_thinking: false },
    } as never);
  } catch (error) {
    const code = extractCfCode(error);
    logFail("model_call", { error, code });
    return failStage(502, "model_failed", "model_call", code);
  }
  const text = extractReplyText(reply);
  if (text === null) {
    logFail("model_output_shape", { output: describeModelOutput(reply) });
    return failStage(502, "bad_result", "model_output_shape");
  }
  const parsed = parseCheckAnswer(text);
  if (!parsed) {
    logFail("check_parse", { output: describeModelOutput(reply), contentLength: text.length });
    return failStage(502, "check_unreadable", "check_parse");
  }

  const result = computeVerdict(parsed, expected);
  const yes = result.answers.filter((answer) => answer.ok).length;
  console.log(JSON.stringify({ event: "photo_check", ok: true, productId, presets, verdict: result.verdict, yes, no: result.answers.length - yes, neurons, ms: Date.now() - started }));
  return json({ ok: true, verdict: result.verdict, answers: result.answers, spent, left: Math.max(0, STUDIO_DAILY_CAP - spent) });
}

async function previewPending(env: Env, pendingId: string): Promise<Response> {
  if (!PENDING_ID_PATTERN.test(pendingId)) return fail(400, "invalid_id");
  const found = await env.PHOTOS_KV.getWithMetadata<PendingMeta>(`pending:${pendingId}`, "arrayBuffer");
  if (!found.value || !isPendingMeta(found.metadata)) return fail(404, "pending_gone");
  return new Response(found.value, {
    status: 200,
    headers: {
      "Content-Type": found.metadata.type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      "Content-Disposition": "inline",
    },
  });
}

async function confirmPending(request: Request, env: Env): Promise<Response> {
  const started = Date.now();
  const body = await readJson(request);
  if (!body) return fail(400, "bad_json");
  const { pendingId, productId } = body;
  if (typeof pendingId !== "string" || !PENDING_ID_PATTERN.test(pendingId)) return fail(400, "invalid_id");
  if (!isProductId(productId)) return fail(400, "unknown_product");

  const kv = env.PHOTOS_KV;
  const pending = await kv.getWithMetadata<PendingMeta>(`pending:${pendingId}`, "arrayBuffer");
  if (!pending.value || !isPendingMeta(pending.metadata)) return fail(404, "pending_gone");
  // Подтверждать можно только тот товар, для которого получено превью
  if (pending.metadata.productId !== productId) return fail(400, "product_mismatch");
  const { type, size } = pending.metadata;

  const added = addVersion(await readMeta(kv, productId));
  await kv.put(imgKey(productId, added.n), pending.value, { metadata: { type, size } });
  await kv.put(`meta:${productId}`, JSON.stringify(added.meta));
  const index = await readIndex(kv);
  index[productId] = added.n;
  await kv.put("index", JSON.stringify(index));
  await kv.delete(`pending:${pendingId}`);
  for (const old of added.dropped) await kv.delete(imgKey(productId, old));

  console.log(JSON.stringify({ event: "photo_replace", productId, size, type, ms: Date.now() - started }));
  return json({ ok: true, productId, version: added.n });
}

async function revertPhoto(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body) return fail(400, "bad_json");
  const { productId } = body;
  const target = body.to ?? "previous";
  if (!isProductId(productId)) return fail(400, "unknown_product");
  if (target !== "previous" && target !== "original") return fail(400, "invalid_target");

  const kv = env.PHOTOS_KV;
  const meta = await readMeta(kv, productId);
  const index = await readIndex(kv);

  if (target === "previous") {
    const previous = previousVersion(meta);
    if (previous === null) return fail(409, "no_previous");
    await kv.put(`meta:${productId}`, JSON.stringify({ ...meta, current: previous }));
    index[productId] = previous;
    await kv.put("index", JSON.stringify(index));
    console.log(JSON.stringify({ event: "photo_revert", productId, to: "previous" }));
    return json({ ok: true, productId, version: previous });
  }

  // «Исходное»: замена убирается совсем (снова виден файл из public/products), сохранённые версии удаляются
  delete index[productId];
  await kv.put("index", JSON.stringify(index));
  await kv.delete(`meta:${productId}`);
  for (const n of meta.versions) await kv.delete(imgKey(productId, n));
  console.log(JSON.stringify({ event: "photo_revert", productId, to: "original" }));
  return json({ ok: true, productId, version: null });
}

async function cancelPending(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body) return fail(400, "bad_json");
  const { pendingId } = body;
  if (typeof pendingId !== "string" || !PENDING_ID_PATTERN.test(pendingId)) return fail(400, "invalid_id");
  await env.PHOTOS_KV.delete(`pending:${pendingId}`);
  return json({ ok: true });
}

/** Список товаров с заменой для кабинета */
async function listReplaced(env: Env): Promise<Response> {
  const kv = env.PHOTOS_KV;
  const index = await readIndex(kv);
  const photos = await Promise.all(
    Object.keys(index).map(async (productId) => {
      const meta = await readMeta(kv, productId);
      // Тип текущей версии нужен кабинету для имени файла при скачивании; читаются только метаданные, поток не разбирается
      let type: ImageType | null = null;
      try {
        const found = await kv.getWithMetadata<{ type?: unknown }>(imgKey(productId, index[productId]), "stream");
        if (isImageType(found.metadata?.type)) type = found.metadata.type;
        await (found.value as ReadableStream | null)?.cancel?.().catch(() => undefined);
      } catch {
        type = null;
      }
      return { productId, version: index[productId], versions: meta.versions.length, canPrevious: previousVersion(meta) !== null, type };
    }),
  );
  return json({ ok: true, photos });
}

/**
 * Маршруты /api/staff/photos/*. Сессию (401) уже проверил handleStaffApi. Здесь: Origin и Content-Type для POST (JSON; у upload — octet-stream), роль owner, затем действие.
 * parts: ["api", "staff", "photos", действие, id].
 */
export async function handlePhotosApi(
  request: Request,
  env: Env,
  url: URL,
  member: StaffSession,
  nowMs: number,
  deps: PhotoDeps,
  parts: string[],
): Promise<Response> {
  const action = parts[3];
  const isPost = request.method === "POST";
  const known =
    (parts.length === 3 && request.method === "GET") ||
    (parts.length === 4 && ["fetch", "upload", "generate", "check", "confirm", "revert", "cancel"].includes(action) && isPost) ||
    (parts.length === 4 && action === "studio" && request.method === "GET") ||
    (parts.length === 5 && action === "pending" && request.method === "GET");
  if (!known) {
    const exists = parts.length === 3 || (parts.length === 4 && ["fetch", "upload", "generate", "check", "studio", "confirm", "revert", "cancel"].includes(action)) || (parts.length === 5 && action === "pending");
    return exists ? fail(405, "method_not_allowed") : fail(404, "not_found");
  }
  if (isPost) {
    if (!deps.isOwnSite(request, url)) return fail(403, "forbidden_origin");
    // Исключение из правила «только JSON» одно: маршрут upload и только значение application/octet-stream (сырые байты файла)
    const contentType = (request.headers.get("Content-Type") ?? "").toLowerCase();
    const typeOk = action === "upload" ? contentType.split(";")[0].trim() === UPLOAD_CONTENT_TYPE : contentType.startsWith("application/json");
    if (!typeOk) return fail(403, "bad_content_type");
  }
  // Строгое сравнение: «Owner», «OWNER», «manager» и пустая роль не проходят
  if (member.role !== OWNER_ROLE) return fail(403, "owner_only");
  if (!env.PHOTOS_KV) return fail(503, "storage_unavailable");

  try {
    if (parts.length === 3) return await listReplaced(env);
    if (action === "fetch") return await receivePhoto(request, env, nowMs, deps);
    if (action === "upload") return await uploadPhoto(request, env, url, nowMs, deps);
    if (action === "generate") return await generatePhoto(request, env, url, nowMs, deps);
    if (action === "check") return await checkPhoto(request, env, url, nowMs, deps);
    if (action === "studio") return await studioStatus(env, nowMs);
    if (action === "confirm") return await confirmPending(request, env);
    if (action === "revert") return await revertPhoto(request, env);
    if (action === "cancel") return await cancelPending(request, env);
    return await previewPending(env, parts[4]);
  } catch (error) {
    console.log(JSON.stringify({ event: "photo_api", action, status: 503, errorType: error instanceof Error ? error.name.slice(0, 40) : typeof error }));
    return fail(503, "storage_unavailable");
  }
}

// ---------- публичная часть ----------

const PUBLIC_LIST_CACHE = "public, max-age=60";
const PHOTO_IMMUTABLE = "public, max-age=31536000, immutable";
const PHOTO_SHORT = "public, max-age=60";

function notFound(): Response {
  return Response.json({ error: "Не найдено" }, { status: 404, headers: { "Cache-Control": "no-store" } });
}

/**
 * GET /api/photos → {"<productId>": <версия>}; при любой ошибке KV {} и 200 (каталог не должен ломаться).
 * GET /api/photo/<productId>?v=<n> → байты действующей версии. Без входа; кроме версий и байтов фото ничего не отдают.
 * Возвращает null, если адрес не относится к фото.
 */
export async function handlePublicPhotos(request: Request, env: Env, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const isList = path === "/api/photos";
  const isOne = path.startsWith("/api/photo/");
  if (!isList && !isOne) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return Response.json({ error: "Метод не разрешён" }, { status: 405, headers: { Allow: "GET, HEAD", "Cache-Control": "no-store" } });
  }

  if (isList) {
    let index: Record<string, number> = {};
    try {
      if (env.PHOTOS_KV) index = await readIndex(env.PHOTOS_KV);
    } catch {
      index = {};
    }
    return Response.json(index, { status: 200, headers: { "Cache-Control": PUBLIC_LIST_CACHE } });
  }

  const productId = path.slice("/api/photo/".length);
  if (!isProductId(productId) || !env.PHOTOS_KV) return notFound();
  try {
    const meta = await readMeta(env.PHOTOS_KV, productId);
    if (meta.current === null) return notFound();
    const found = await env.PHOTOS_KV.getWithMetadata<{ type?: unknown }>(imgKey(productId, meta.current), "arrayBuffer");
    if (!found.value) return notFound();
    const type = isImageType(found.metadata?.type) ? found.metadata.type : "application/octet-stream";
    // Адрес с текущим номером версии не меняется никогда, поэтому его можно кэшировать надолго; остальное — ненадолго
    const cache = url.searchParams.get("v") === String(meta.current) ? PHOTO_IMMUTABLE : PHOTO_SHORT;
    return new Response(found.value, {
      status: 200,
      headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": cache },
    });
  } catch {
    return Response.json({ error: "Фото сейчас недоступно" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
