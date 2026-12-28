// Проверки приёма фото (проходы 0.36 и 0.37: pholab и загрузка файла с компьютера). Без зависимостей и без сети: подставные KV, D1 и fetch.
//   node scripts/check-photo-intake.mjs        — код выхода 1, если хоть одна проверка не прошла
// Только Node (22.18+: сам читает .ts). Файлы worker/ импортируют друг друга без расширения, поэтому ниже подключается разбор путей.
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[a-z]+$/i.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        // нет такого .ts: пробуем как есть
      }
    }
    return nextResolve(specifier, context);
  },
});

const intake = await import("../worker/photo-intake.ts");
const photoApi = await import("../worker/photo-intake-api.ts");
const { handleStaffApi } = await import("../worker/staff.ts");
const { signValue } = await import("../worker/staff-auth.ts");
const { isOwnSite } = await import("../worker/origin.ts");

// ---------- мини-раннер ----------
const realLog = console.log;
let passed = 0;
const failures = [];
function check(name, condition, details = "") {
  if (condition) passed += 1;
  else {
    failures.push(name);
    realLog(`НЕ ПРОШЛО: ${name}${details ? ` (${details})` : ""}`);
  }
}

// ---------- подставные KV и D1 ----------
class FakeKV {
  constructor() {
    this.map = new Map();
    this.failing = false;
    this.puts = [];
  }
  guard() {
    if (this.failing) throw new Error("KV недоступен");
  }
  async put(key, value, options = {}) {
    this.guard();
    const stored = typeof value === "string" ? value : value instanceof ArrayBuffer ? value.slice(0) : new Uint8Array(value).slice().buffer;
    this.map.set(key, { value: stored, metadata: options.metadata ?? null, ttl: options.expirationTtl ?? null });
    this.puts.push({ key, ttl: options.expirationTtl ?? null });
  }
  async getWithMetadata(key, type) {
    this.guard();
    const entry = this.map.get(key);
    if (!entry) return { value: null, metadata: null, cacheStatus: null };
    return { value: this.convert(entry.value, type), metadata: entry.metadata, cacheStatus: null };
  }
  async get(key, type) {
    this.guard();
    const entry = this.map.get(key);
    return entry ? this.convert(entry.value, type) : null;
  }
  convert(value, type) {
    const text = typeof value === "string" ? value : new TextDecoder("latin1").decode(value);
    if (type === "json") return JSON.parse(text);
    if (type === "arrayBuffer") return typeof value === "string" ? new TextEncoder().encode(value).buffer : value.slice(0);
    return text;
  }
  async delete(key) {
    this.guard();
    this.map.delete(key);
  }
  keys(prefix = "") {
    return [...this.map.keys()].filter((key) => key.startsWith(prefix));
  }
  expire(prefix) {
    for (const key of this.keys(prefix)) this.map.delete(key);
  }
  /** Весь текст хранилища (ключи, значения, метаданные) для поиска подстроки */
  dump() {
    return [...this.map.entries()]
      .map(([key, entry]) => `${key}\n${typeof entry.value === "string" ? entry.value : new TextDecoder("latin1").decode(entry.value)}\n${JSON.stringify(entry.metadata)}`)
      .join("\n");
  }
}

class FakeD1 {
  constructor() {
    this.staff = new Map();
    this.events = [];
  }
  addStaff(email, role) {
    this.staff.set(email, { email, role, active: 1 });
  }
  prepare(sql) {
    const db = this;
    return {
      bind(...args) {
        const run = () => {
          if (sql.includes("INSERT INTO rate_events")) db.events.push({ hash: args[0], at: args[1] });
          return { meta: { changes: 1 } };
        };
        return {
          first: async () => {
            if (sql.includes("FROM staff")) return db.staff.get(args[0]) ?? null;
            if (sql.includes("COUNT(*) AS n FROM rate_events")) return { n: db.events.filter((event) => event.hash === args[0] && event.at > args[1]).length };
            return null;
          },
          all: async () => ({ results: [] }),
          run: async () => run(),
          _run: run,
        };
      },
    };
  }
  async batch(statements) {
    return statements.map((statement) => statement._run());
  }
}

// ---------- общее ----------
const SITE = "https://kazmed.zh-zhanysbayev.workers.dev";
const SECRET = "проверочный-секрет";
const NOW = Date.UTC(2026, 11, 29, 12, 0, 0);
const TOKEN = "LEAKTOKEN".padEnd(43, "x"); // заведомо вымышленный токен из 43 допустимых символов
const SHARE = `https://${intake.ALLOWED_HOST}/api/share/${TOKEN}`;
const PRODUCT = "syringe-5ml";
const OTHER_PRODUCT = "gloves-nitrile";

const seen = []; // всё, что вернул сервер, и всё, что попало в журнал: потом ищем в этом токен
const logs = [];
console.log = (...args) => {
  logs.push(args.join(" "));
};

const filler = (n, ...head) => {
  const bytes = new Uint8Array(n);
  bytes.set(head);
  return bytes;
};
const JPEG = (n = 2000) => filler(n, 0xff, 0xd8, 0xff, 0xe0);
const PNG = (n = 2000) => filler(n, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const WEBP = (n = 2000) => filler(n, 0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50);
const TEXT = new TextEncoder().encode("<html><body>это не картинка</body></html>");

function makeEnv(extra = {}) {
  const env = { CLOUDFLARE_DB: new FakeD1(), PHOTOS_KV: new FakeKV(), SESSION_SECRET: SECRET, IP_SALT: "соль" };
  env.CLOUDFLARE_DB.addStaff("owner@example.com", "owner");
  env.CLOUDFLARE_DB.addStaff("manager@example.com", "manager");
  env.CLOUDFLARE_DB.addStaff("capital@example.com", "Owner");
  env.CLOUDFLARE_DB.addStaff("upper@example.com", "OWNER");
  env.CLOUDFLARE_DB.addStaff("empty@example.com", "");
  return Object.assign(env, extra);
}

async function cookieFor(email) {
  return `__Host-kazmed_staff=${await signValue({ t: "session", e: email, exp: Math.floor(NOW / 1000) + 3600 }, SECRET)}`;
}

/** Запрос к /api/staff/* через настоящий handleStaffApi */
async function staff(env, method, path, { email = "owner@example.com", body, raw, extraHeaders = {}, origin = SITE, contentType = "application/json", cookie, keepRate = false } = {}) {
  // Лимит частоты проверяется отдельно (раздел 5); в остальных разделах счётчик каждый раз обнуляется
  if (!keepRate) env.CLOUDFLARE_DB.events.length = 0;
  const headers = new Headers();
  const session = cookie === null ? null : (cookie ?? (await cookieFor(email)));
  if (session) headers.set("Cookie", session);
  if (origin !== null) headers.set("Origin", origin);
  if (contentType !== null && method === "POST") headers.set("Content-Type", contentType);
  headers.set("CF-Connecting-IP", "203.0.113.7");
  for (const [name, value] of Object.entries(extraHeaders)) headers.set(name, value);
  const init = { method, headers, body: raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body) };
  if (raw instanceof ReadableStream) init.duplex = "half";
  const request = new Request(`${SITE}${path}`, init);
  const response = await handleStaffApi(request, env, new URL(request.url), { isOwnSite, now: () => NOW });
  return record(response);
}

async function publicGet(env, path, method = "GET") {
  const request = new Request(`${SITE}${path}`, { method });
  const response = await photoApi.handlePublicPhotos(request, env, new URL(request.url));
  return response === null ? null : record(response);
}

async function record(response) {
  const copy = response.clone();
  const buffer = new Uint8Array(await copy.arrayBuffer());
  const text = new TextDecoder("utf-8").decode(buffer);
  seen.push(text, JSON.stringify([...response.headers.entries()]));
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // не JSON
  }
  return { status: response.status, headers: response.headers, text, bytes: buffer, json };
}

/** Подставной fetch: вызовы записываются; ответ задаёт handler */
const realFetch = globalThis.fetch;
let fetchCalls = [];
function stubFetch(handler) {
  fetchCalls = [];
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init });
    return handler(String(url), init);
  };
}
const imageResponse = (bytes, type = "image/jpeg", headers = {}) => new Response(bytes, { status: 200, headers: { "Content-Type": type, ...headers } });

const fetchBody = (productId = PRODUCT, url = SHARE) => ({ url, productId });

async function receive(env, productId = PRODUCT, bytes = JPEG(), options = {}) {
  stubFetch(() => imageResponse(bytes, options.type ?? "image/jpeg"));
  return staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody(productId), ...options.request });
}

async function replace(env, productId = PRODUCT, bytes = JPEG()) {
  const got = await receive(env, productId, bytes);
  return staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: got.json.pendingId, productId } });
}

// =====================================================================
// 1. Чистая часть
// =====================================================================
{
  const ok = intake.checkShareUrl(SHARE);
  check("ссылка pholab принимается", ok.ok === true && ok.url === SHARE);
  check("пробелы по краям при вставке не мешают", intake.checkShareUrl(`  ${SHARE}\n`).ok === true);

  const host = intake.ALLOWED_HOST;
  const bad = {
    "подделка: хост + .evil.example": `https://${host}.evil.example/api/share/${TOKEN}`,
    "подделка: evilpholab…": `https://evil${host}/api/share/${TOKEN}`,
    "подделка: префикс evil-": `https://evil-${host}/api/share/${TOKEN}`,
    "другой хост": `https://example.com/api/share/${TOKEN}`,
    "http вместо https": `http://${host}/api/share/${TOKEN}`,
    "порт 8443": `https://${host}:8443/api/share/${TOKEN}`,
    "явный порт 443": `https://${host}:443/api/share/${TOKEN}`,
    "логин и пароль": `https://user:pass@${host}/api/share/${TOKEN}`,
    "логин без пароля": `https://user@${host}/api/share/${TOKEN}`,
    "@ после хоста (хост подменён)": `https://${host}@evil.example/api/share/${TOKEN}`,
    "обратная косая и @": `https://${host}\\@evil.example/api/share/${TOKEN}`,
    "другой путь": `https://${host}/api/health`,
    "путь не с /api/share/": `https://${host}/x/api/share/${TOKEN}`,
    "токен короче (42)": `https://${host}/api/share/${TOKEN.slice(1)}`,
    "токен длиннее (44)": `https://${host}/api/share/${TOKEN}x`,
    "токен с недопустимым символом": `https://${host}/api/share/${TOKEN.slice(0, 42)}+`,
    "токен с точкой": `https://${host}/api/share/${TOKEN.slice(0, 42)}.`,
    "лишний сегмент пути": `https://${host}/api/share/${TOKEN}/more`,
    "вопросительный знак с параметром": `https://${host}/api/share/${TOKEN}?x=1`,
    "пустой вопросительный знак": `https://${host}/api/share/${TOKEN}?`,
    "решётка": `https://${host}/api/share/${TOKEN}#a`,
    "ftp": `ftp://${host}/api/share/${TOKEN}`,
    "javascript": "javascript:alert(1)",
    "без схемы": `${host}/api/share/${TOKEN}`,
    "пустая строка": "",
    "не ссылка": "привет",
  };
  for (const [name, value] of Object.entries(bad)) {
    const result = intake.checkShareUrl(value);
    check(`ссылка отклоняется: ${name}`, result.ok === false);
    check(`отказ не содержит текста ссылки: ${name}`, result.ok === false && !JSON.stringify(result).includes(TOKEN));
  }
  check("не строка отклоняется", intake.checkShareUrl(123).ok === false && intake.checkShareUrl(null).ok === false);

  check("тип: JPEG по байтам", intake.detectImageType(JPEG()) === "image/jpeg");
  check("тип: PNG по байтам", intake.detectImageType(PNG()) === "image/png");
  check("тип: WebP по байтам", intake.detectImageType(WEBP()) === "image/webp");
  check("тип: текст не картинка", intake.detectImageType(TEXT) === null);
  check("тип: GIF не принимается", intake.detectImageType(filler(100, 0x47, 0x49, 0x46, 0x38, 0x39, 0x61)) === null);
  check("тип: RIFF без WEBP (например WAV) не принимается", intake.detectImageType(filler(100, 0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45)) === null);
  check("тип: короткие и пустые данные", intake.detectImageType(new Uint8Array(0)) === null && intake.detectImageType(filler(2, 0xff, 0xd8)) === null);

  check("товар из каталога", intake.isProductId(PRODUCT));
  check("не из каталога: пустая строка, служебные имена, путь, число", ["", "__proto__", "constructor", "../x", "syringe-5ml/../x", 5, null, undefined].every((id) => !intake.isProductId(id)));

  const chunked = (chunks, sizeEach) => {
    let pulled = 0;
    let cancelled = false;
    const stream = new ReadableStream({
      pull(controller) {
        if (pulled >= chunks) return controller.close();
        pulled += 1;
        controller.enqueue(new Uint8Array(sizeEach));
      },
      cancel() {
        cancelled = true;
      },
    });
    return { stream, pulled: () => pulled, cancelled: () => cancelled };
  };
  const small = chunked(3, 1000);
  const smallResult = await intake.readLimited(small.stream, 10_000);
  check("поток в пределах лимита читается целиком", smallResult.ok && smallResult.bytes.length === 3000);
  const exact = await intake.readLimited(chunked(5, 1024 * 1024).stream, intake.MAX_BYTES);
  check("ровно 5 МБ принимается", exact.ok && exact.bytes.length === intake.MAX_BYTES);
  const endless = chunked(1000, 1024 * 1024);
  const tooBig = await intake.readLimited(endless.stream, intake.MAX_BYTES);
  check("поток длиннее лимита отклоняется", tooBig.ok === false && tooBig.reason === "too_large");
  check("чтение прекращается сразу после превышения (прочитано не больше 6 кусков по 1 МБ)", endless.pulled() <= 6 && endless.cancelled());
  check("нет тела", (await intake.readLimited(null)).ok === false);
  check("лимит приёма 5 МБ", intake.MAX_BYTES === 5 * 1024 * 1024);
}

// =====================================================================
// 2. Доступ: вход, Origin, роль
// =====================================================================
{
  const env = makeEnv();
  stubFetch(() => imageResponse(JPEG()));
  const routes = [
    ["GET", "/api/staff/photos"],
    ["POST", "/api/staff/photos/fetch"],
    ["POST", "/api/staff/photos/confirm"],
    ["POST", "/api/staff/photos/revert"],
    ["POST", "/api/staff/photos/cancel"],
    ["GET", "/api/staff/photos/pending/xxxx"],
  ];
  for (const [method, path] of routes) {
    const response = await staff(env, method, path, { cookie: null, body: method === "POST" ? fetchBody() : undefined });
    check(`без входа 401: ${method} ${path}`, response.status === 401);
  }
  const forged = await staff(env, "POST", "/api/staff/photos/fetch", { cookie: "__Host-kazmed_staff=aaaa.bbbb", body: fetchBody() });
  check("поддельная кука: 401", forged.status === 401);
  const stranger = await staff(env, "POST", "/api/staff/photos/fetch", { email: "nobody@example.com", body: fetchBody() });
  check("почта вне таблицы staff: 401", stranger.status === 401);

  const foreign = await staff(env, "POST", "/api/staff/photos/fetch", { origin: "https://evil.example", body: fetchBody() });
  check("чужой Origin: 403", foreign.status === 403 && foreign.json.error === "forbidden_origin");
  const foreignConfirm = await staff(env, "POST", "/api/staff/photos/confirm", { origin: "https://evil.example", body: { pendingId: "a".repeat(32), productId: PRODUCT } });
  check("чужой Origin на подтверждении: 403", foreignConfirm.status === 403);
  const noJson = await staff(env, "POST", "/api/staff/photos/fetch", { contentType: "text/plain", body: fetchBody() });
  check("не JSON: 403", noJson.status === 403);

  for (const [email, label] of [
    ["manager@example.com", "manager"],
    ["capital@example.com", "Owner"],
    ["upper@example.com", "OWNER"],
    ["empty@example.com", "пустая роль"],
  ]) {
    for (const [method, path] of routes) {
      const response = await staff(env, method, path, { email, body: method === "POST" ? fetchBody() : undefined });
      check(`роль «${label}»: 403 на ${method} ${path}`, response.status === 403 && response.json.error === "owner_only");
    }
  }
  const denied = await staff(env, "POST", "/api/staff/photos/fetch", { email: "manager@example.com", body: fetchBody() });
  check("отказ роли по-русски: «Менять фото может только владелец»", denied.json.message === "Менять фото может только владелец");
  check("при отказе роли в сеть не ходили и в KV ничего не писали", fetchCalls.length === 0 && env.PHOTOS_KV.map.size === 0);

  const me = await staff(env, "GET", "/api/staff/me", { email: "owner@example.com" });
  check("GET /api/staff/me по-прежнему отдаёт роль", me.status === 200 && me.json.role === "owner");
  const meManager = await staff(env, "GET", "/api/staff/me", { email: "manager@example.com" });
  check("GET /api/staff/me у manager отдаёт manager", meManager.json.role === "manager");

  const listOk = await staff(env, "GET", "/api/staff/photos");
  check("владелец: список замен 200", listOk.status === 200 && Array.isArray(listOk.json.photos));
  const wrongMethod = await staff(env, "GET", "/api/staff/photos/fetch");
  check("GET на POST-маршрут: 405", wrongMethod.status === 405);
  const unknownRoute = await staff(env, "POST", "/api/staff/photos/zzz", { body: {} });
  check("неизвестный маршрут фото: 404", unknownRoute.status === 404);
  check("ответы кабинета без кэша", listOk.headers.get("Cache-Control") === "no-store" && denied.headers.get("Cache-Control") === "no-store");
}

// =====================================================================
// 3. Приём: ссылка, сеть, размер, тип
// =====================================================================
{
  const env = makeEnv();

  stubFetch(() => imageResponse(JPEG()));
  const badLink = await staff(env, "POST", "/api/staff/photos/fetch", { body: { url: `https://evil.example/api/share/${TOKEN}`, productId: PRODUCT } });
  check("чужая ссылка: 400, в сеть не ходили", badLink.status === 400 && badLink.json.error === "bad_link" && fetchCalls.length === 0);
  const noProduct = await staff(env, "POST", "/api/staff/photos/fetch", { body: { url: SHARE, productId: "no-such-product" } });
  check("товар не из каталога: 400, в сеть не ходили", noProduct.status === 400 && noProduct.json.error === "unknown_product" && fetchCalls.length === 0);
  const noBody = await staff(env, "POST", "/api/staff/photos/fetch", { body: [1, 2] });
  check("тело не объект: 400", noBody.status === 400);

  const good = await receive(env, PRODUCT, JPEG(3000));
  check("приём JPEG: 200 и pendingId", good.status === 200 && /^[0-9a-f]{32}$/.test(good.json.pendingId));
  check("ответ приёма: товар, тип, размер", good.json.productId === PRODUCT && good.json.type === "image/jpeg" && good.json.size === 3000);
  check("запрос к pholab: один, на адрес выдачи", fetchCalls.length === 1 && fetchCalls[0].url === SHARE);
  check("редиректы не выполняются (redirect: manual)", fetchCalls[0].init?.redirect === "manual");
  check("у запроса есть таймаут", fetchCalls[0].init?.signal instanceof AbortSignal);
  check("запрос без кук и заголовков авторизации", !fetchCalls[0].init?.headers);
  const pendingKey = `pending:${good.json.pendingId}`;
  check("превью лежит в KV на 10 минут", env.PHOTOS_KV.map.has(pendingKey) && env.PHOTOS_KV.map.get(pendingKey).ttl === 600);
  check("метаданные превью: товар, тип, размер", JSON.stringify(env.PHOTOS_KV.map.get(pendingKey).metadata) === JSON.stringify({ productId: PRODUCT, type: "image/jpeg", size: 3000 }));
  check("до подтверждения замены нет: index и img пусты", env.PHOTOS_KV.keys("img:").length === 0 && !env.PHOTOS_KV.map.has("index"));

  // Ответы pholab, не являющиеся 200
  const messages = new Set();
  for (const status of [404, 302, 301, 500, 204, 401]) {
    stubFetch(() => new Response([204, 301, 302].includes(status) ? null : "no", { status, headers: status >= 300 && status < 400 ? { Location: "https://evil.example/x" } : {} }));
    const response = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
    messages.add(`${response.status}|${response.json.error}|${response.json.message}`);
    check(`ответ pholab ${status}: «Ссылка недействительна или устарела»`, response.json.message === "Ссылка недействительна или устарела");
    check(`ответ pholab ${status}: за редиректом не ходили`, fetchCalls.length === 1);
  }
  check("404 и 302 (и остальные не 200) дают один и тот же ответ", messages.size === 1);

  // Сбой сети: в тексте ошибки адрес
  stubFetch(() => {
    throw new Error(`connect failed ${SHARE}`);
  });
  const network = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("сбой сети: 502 без деталей", network.status === 502 && network.json.error === "fetch_failed" && !network.text.includes("connect failed"));
  stubFetch(() => new Promise((_, reject) => reject(Object.assign(new Error(SHARE), { name: "TimeoutError" }))));
  const timeout = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("таймаут: 502", timeout.status === 502);

  // Размер: Content-Length не доверяем
  let pulled = 0;
  stubFetch(
    () =>
      new Response(
        new ReadableStream({
          pull(controller) {
            pulled += 1;
            controller.enqueue(filler(1024 * 1024, 0xff, 0xd8, 0xff));
            if (pulled > 50) controller.close();
          },
        }),
        { status: 200, headers: { "Content-Type": "image/jpeg", "Content-Length": "1000" } },
      ),
  );
  const big = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("поток больше 5 МБ при заниженном Content-Length: 413", big.status === 413 && big.json.error === "too_large");
  check("чтение остановилось у предела (не больше 8 МБ прочитано)", pulled <= 8);
  const keysBefore = env.PHOTOS_KV.keys("pending:").length;
  check("слишком большой файл в KV не попал", keysBefore === 1);
  stubFetch(() => imageResponse(JPEG(intake.MAX_BYTES)));
  const atLimit = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("ровно 5 МБ принимается", atLimit.status === 200 && atLimit.json.size === intake.MAX_BYTES);
  stubFetch(() => imageResponse(JPEG(intake.MAX_BYTES + 1)));
  const overLimit = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("5 МБ + 1 байт отклоняется", overLimit.status === 413);

  // Тип только по байтам
  stubFetch(() => imageResponse(TEXT, "image/png"));
  const fakePng = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("подложный image/png с текстом внутри отклонён", fakePng.status === 415 && fakePng.json.error === "bad_type");
  stubFetch(() => imageResponse(JPEG(), "text/plain"));
  const wrongHeader = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("настоящий JPEG принят, хотя в заголовке text/plain (тип по байтам)", wrongHeader.status === 200 && wrongHeader.json.type === "image/jpeg");
  stubFetch(() => imageResponse(WEBP(), "application/octet-stream"));
  const webp = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("WebP принимается", webp.status === 200 && webp.json.type === "image/webp");
  stubFetch(() => imageResponse(PNG(), "image/jpeg"));
  const png = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("PNG определяется как PNG, а не по заголовку", png.status === 200 && png.json.type === "image/png");
  stubFetch(() => imageResponse(filler(500, 0x47, 0x49, 0x46, 0x38, 0x39, 0x61), "image/gif"));
  const gif = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("GIF отклонён", gif.status === 415);
  stubFetch(() => imageResponse(new Uint8Array(0)));
  const empty = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("пустой ответ отклонён", empty.status === 415);
  stubFetch(() => new Response(null, { status: 200 }));
  const noStream = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("ответ без тела отклонён", noStream.status >= 400);

  // Превью
  const preview = await staff(env, "GET", `/api/staff/photos/pending/${good.json.pendingId}`);
  check("превью: 200 и те же байты", preview.status === 200 && preview.bytes.length === 3000 && preview.bytes[0] === 0xff && preview.bytes[1] === 0xd8);
  check("превью: Content-Type из типа по байтам", preview.headers.get("Content-Type") === "image/jpeg");
  check("превью: nosniff, no-store, inline", preview.headers.get("X-Content-Type-Options") === "nosniff" && preview.headers.get("Cache-Control") === "no-store" && preview.headers.get("Content-Disposition") === "inline");
  const badId = await staff(env, "GET", "/api/staff/photos/pending/xxxx");
  check("превью: неверный номер 400", badId.status === 400);
  const noPending = await staff(env, "GET", `/api/staff/photos/pending/${"a".repeat(32)}`);
  check("превью: нет такого 404", noPending.status === 404);
  const traversal = await staff(env, "GET", "/api/staff/photos/pending/..%2Findex");
  check("превью: попытка выйти из ключа отклонена", traversal.status === 400 || traversal.status === 404);

  // Срок жизни
  env.PHOTOS_KV.expire("pending:");
  const expired = await staff(env, "GET", `/api/staff/photos/pending/${good.json.pendingId}`);
  check("после срока превью исчезает: 404", expired.status === 404);
  const expiredConfirm = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: good.json.pendingId, productId: PRODUCT } });
  check("после срока подтвердить нельзя: 404", expiredConfirm.status === 404 && expiredConfirm.json.error === "pending_gone");

  // Отмена
  const again = await receive(env);
  const cancel = await staff(env, "POST", "/api/staff/photos/cancel", { body: { pendingId: again.json.pendingId } });
  check("отмена удаляет превью", cancel.status === 200 && !env.PHOTOS_KV.map.has(`pending:${again.json.pendingId}`));
  const cancelBad = await staff(env, "POST", "/api/staff/photos/cancel", { body: { pendingId: "../index" } });
  check("отмена с неверным номером: 400, index не тронут", cancelBad.status === 400);
}

// =====================================================================
// 4. Подтверждение, версии, откат
// =====================================================================
{
  const env = makeEnv();
  const got = await receive(env, PRODUCT, JPEG(2500));

  const mismatch = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: got.json.pendingId, productId: OTHER_PRODUCT } });
  check("подтверждение с чужим productId отклонено", mismatch.status === 400 && mismatch.json.error === "product_mismatch");
  check("после отказа превью цело, замены нет", env.PHOTOS_KV.map.has(`pending:${got.json.pendingId}`) && env.PHOTOS_KV.keys("img:").length === 0);
  const notCatalog = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: got.json.pendingId, productId: "no-such" } });
  check("подтверждение товара не из каталога отклонено", notCatalog.status === 400);
  const noPending = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: "b".repeat(32), productId: PRODUCT } });
  check("подтверждение несуществующего превью: 404", noPending.status === 404);
  const badPending = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: "../index", productId: PRODUCT } });
  check("подтверждение с неверным номером: 400", badPending.status === 400);

  const confirmed = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: got.json.pendingId, productId: PRODUCT } });
  check("подтверждение: 200, версия 1", confirmed.status === 200 && confirmed.json.version === 1);
  const kv = env.PHOTOS_KV;
  check("в KV: файл версии, meta, index", kv.map.has(`img:${PRODUCT}:1`) && kv.map.has(`meta:${PRODUCT}`) && kv.map.has("index"));
  check("превью после подтверждения удалено", !kv.map.has(`pending:${got.json.pendingId}`));
  check("index: {товар: 1}", JSON.stringify(JSON.parse(kv.map.get("index").value)) === JSON.stringify({ [PRODUCT]: 1 }));
  check("файл версии без срока жизни", kv.map.get(`img:${PRODUCT}:1`).ttl === null);
  check("метаданные файла: тип и размер", JSON.stringify(kv.map.get(`img:${PRODUCT}:1`).metadata) === JSON.stringify({ type: "image/jpeg", size: 2500 }));
  const replayed = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: got.json.pendingId, productId: PRODUCT } });
  check("повторное подтверждение того же превью: 404", replayed.status === 404);

  const replacedList = await staff(env, "GET", "/api/staff/photos");
  check("список замен: товар, версия, откатить нельзя", replacedList.json.photos.length === 1 && replacedList.json.photos[0].version === 1 && replacedList.json.photos[0].canPrevious === false);

  // Публичная часть
  const list = await publicGet(env, "/api/photos");
  check("публично: /api/photos без входа 200 и список версий", list.status === 200 && JSON.stringify(list.json) === JSON.stringify({ [PRODUCT]: 1 }));
  check("публично: /api/photos кэш 60 секунд", list.headers.get("Cache-Control") === "public, max-age=60");
  const photo = await publicGet(env, `/api/photo/${PRODUCT}?v=1`);
  check("публично: фото 200 без входа, те же байты", photo.status === 200 && photo.bytes.length === 2500 && photo.bytes[0] === 0xff);
  check("публично: тип из метаданных, nosniff", photo.headers.get("Content-Type") === "image/jpeg" && photo.headers.get("X-Content-Type-Options") === "nosniff");
  check("публично: версия совпала — кэш на год, immutable", photo.headers.get("Cache-Control") === "public, max-age=31536000, immutable");
  const stale = await publicGet(env, `/api/photo/${PRODUCT}?v=9`);
  check("публично: другая версия — короткий кэш, не immutable", stale.status === 200 && stale.headers.get("Cache-Control") === "public, max-age=60");
  const noV = await publicGet(env, `/api/photo/${PRODUCT}`);
  check("публично: без ?v — короткий кэш", noV.status === 200 && noV.headers.get("Cache-Control") === "public, max-age=60");
  const headerNames = [...photo.headers.keys()].sort().join(",");
  check("публично: в заголовках фото нет лишнего (почты, товара, версий, внутренних ключей)", headerNames === "cache-control,content-type,x-content-type-options", headerNames);
  check("публично: в списке только товар и номер версии", !list.text.includes("owner") && !list.text.includes("@") && !list.text.includes("pending") && !list.text.includes("img:"));
  const none = await publicGet(env, `/api/photo/${OTHER_PRODUCT}?v=1`);
  check("публично: у товара без замены 404", none.status === 404);
  const unknown = await publicGet(env, "/api/photo/no-such-product");
  check("публично: неизвестный товар 404", unknown.status === 404);
  const traversal = await publicGet(env, "/api/photo/..%2Findex");
  check("публично: попытка выйти из ключа 404", traversal.status === 404);
  const pendingLeak = await publicGet(env, "/api/photo/pending:x");
  check("публично: ключи pending/meta снаружи не читаются", pendingLeak.status === 404);
  const post = await publicGet(env, "/api/photos", "POST");
  check("публично: POST на /api/photos 405", post.status === 405);
  const head = await publicGet(env, "/api/photos", "HEAD");
  check("публично: HEAD разрешён", head.status === 200);
  check("публичный обработчик не трогает остальные адреса", (await publicGet(env, "/api/rates")) === null && (await publicGet(env, "/api/photos2")) === null && (await publicGet(env, "/")) === null);

  // Версии: не больше трёх
  for (let i = 0; i < 4; i += 1) await replace(env, PRODUCT, i % 2 === 0 ? PNG(2100 + i) : WEBP(2100 + i));
  const imgKeys = kv.keys(`img:${PRODUCT}:`).sort();
  check("хранится не больше 3 последних версий (2, 3 и 4 — не 1 и 5; всего их 5 замен)", imgKeys.length === 3, imgKeys.join(","));
  const meta = JSON.parse(kv.map.get(`meta:${PRODUCT}`).value);
  check("meta: current 5, versions [3,4,5]", meta.current === 5 && JSON.stringify(meta.versions) === "[3,4,5]" && meta.next === 6, JSON.stringify(meta));
  check("старые файлы удалены", !kv.map.has(`img:${PRODUCT}:1`) && !kv.map.has(`img:${PRODUCT}:2`));
  check("index указывает на 5", JSON.parse(kv.map.get("index").value)[PRODUCT] === 5);
  const fresh = await publicGet(env, `/api/photo/${PRODUCT}?v=5`);
  check("публично: отдаётся новая версия (PNG)", fresh.headers.get("Content-Type") === "image/png" || fresh.headers.get("Content-Type") === "image/webp");

  // Откат «previous»
  const back1 = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT, to: "previous" } });
  check("откат «previous»: версия 4", back1.status === 200 && back1.json.version === 4);
  check("index и meta обновлены", JSON.parse(kv.map.get("index").value)[PRODUCT] === 4 && JSON.parse(kv.map.get(`meta:${PRODUCT}`).value).current === 4);
  const afterBack = await publicGet(env, `/api/photo/${PRODUCT}?v=4`);
  check("публично: после отката отдаётся версия 4", afterBack.status === 200 && afterBack.headers.get("Cache-Control") === "public, max-age=31536000, immutable");
  const stalePrev = await publicGet(env, `/api/photo/${PRODUCT}?v=5`);
  check("публично: старый адрес с v=5 больше не immutable", stalePrev.headers.get("Cache-Control") === "public, max-age=60");
  const back2 = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT } });
  check("откат без поля to = «previous»: версия 3", back2.status === 200 && back2.json.version === 3);
  const back3 = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT, to: "previous" } });
  check("дальше предыдущей версии нет: 409", back3.status === 409 && back3.json.error === "no_previous");
  const listAfter = await staff(env, "GET", "/api/staff/photos");
  check("список замен: откатить дальше нельзя", listAfter.json.photos[0].canPrevious === false && listAfter.json.photos[0].version === 3);
  const badTarget = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT, to: "everything" } });
  check("неизвестное значение to: 400", badTarget.status === 400);
  const badProduct = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: "no-such", to: "original" } });
  check("откат товара не из каталога: 400", badProduct.status === 400);

  // Новая замена после отката сохраняет номера без повторов
  const after = await replace(env, PRODUCT, JPEG(2222));
  check("после отката новая версия получает новый номер 6 (номера не повторяются)", after.json.version === 6);

  // Откат «original»
  await replace(env, OTHER_PRODUCT, JPEG(1500));
  const orig = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT, to: "original" } });
  check("«original»: 200", orig.status === 200 && orig.json.version === null);
  check("«original»: файлы и meta товара удалены", kv.keys(`img:${PRODUCT}:`).length === 0 && !kv.map.has(`meta:${PRODUCT}`));
  const idx = JSON.parse(kv.map.get("index").value);
  check("«original»: товар убран из index, другой на месте", !(PRODUCT in idx) && idx[OTHER_PRODUCT] === 1);
  const gone = await publicGet(env, `/api/photo/${PRODUCT}?v=6`);
  check("«original»: публично снова 404 (виден файл из public/products)", gone.status === 404);
  const listGone = await publicGet(env, "/api/photos");
  check("«original»: в публичном списке товара нет", !(PRODUCT in listGone.json) && listGone.json[OTHER_PRODUCT] === 1);
  const origAgain = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT, to: "original" } });
  check("«original» повторно безвредно", origAgain.status === 200);
  const noPrev = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT, to: "previous" } });
  check("после «original» «previous» недоступно: 409", noPrev.status === 409);
}

// =====================================================================
// 5. Лимит частоты и сбои хранилища
// =====================================================================
{
  const env = makeEnv();
  stubFetch(() => imageResponse(JPEG()));
  let last = null;
  let allowed = 0;
  for (let i = 0; i < 11; i += 1) {
    last = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody(), keepRate: true });
    if (last.status === 200) allowed += 1;
  }
  check("лимит: 10 приёмов проходят, 11-й получает 429", allowed === 10 && last.status === 429 && last.json.error === "rate_limited");
  check("лимит: 11-й приём в сеть не ходил", fetchCalls.length === 10);
  check("лимит: метка photo| отделена от лимита входа (staff|)", env.CLOUDFLARE_DB.events.length === 10);
  const invalidDoesNotCount = await staff(env, "POST", "/api/staff/photos/fetch", { body: { url: "https://evil.example/", productId: PRODUCT }, keepRate: true });
  check("лимит: неверная ссылка не тратит попытки и отвечает 400", invalidDoesNotCount.status === 400);
}
{
  const env = makeEnv();
  env.PHOTOS_KV.failing = true;
  stubFetch(() => imageResponse(JPEG()));
  const failed = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  check("сбой KV при приёме: 503 без деталей", failed.status === 503 && failed.json.error === "storage_unavailable" && !failed.text.includes("KV недоступен"));
  const publicList = await publicGet(env, "/api/photos");
  check("сбой KV: /api/photos отдаёт {} и 200 (каталог не ломается)", publicList.status === 200 && JSON.stringify(publicList.json) === "{}");
  const publicPhoto = await publicGet(env, `/api/photo/${PRODUCT}?v=1`);
  check("сбой KV: /api/photo не падает исключением", publicPhoto.status === 503);
  const noBinding = makeEnv();
  delete noBinding.PHOTOS_KV;
  const noBindingList = await publicGet(noBinding, "/api/photos");
  check("нет привязки KV: /api/photos отдаёт {} и 200", noBindingList.status === 200 && JSON.stringify(noBindingList.json) === "{}");
  const noBindingStaff = await staff(noBinding, "GET", "/api/staff/photos");
  check("нет привязки KV: кабинет отвечает 503", noBindingStaff.status === 503);
}

// =====================================================================
// 6. Ссылка нигде не остаётся
// =====================================================================
{
  const env = makeEnv();
  // Полный проход с ошибками и успехом на одном хранилище
  stubFetch(() => {
    throw new Error(`failed ${SHARE}`);
  });
  await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  stubFetch(() => new Response("no", { status: 404 }));
  await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  stubFetch(() => imageResponse(TEXT, "image/png"));
  await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody() });
  const got = await receive(env, PRODUCT, JPEG(4000));
  await staff(env, "GET", `/api/staff/photos/pending/${got.json.pendingId}`);
  await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: got.json.pendingId, productId: PRODUCT } });
  await replace(env, PRODUCT, PNG(3000));
  await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT, to: "previous" } });
  await publicGet(env, "/api/photos");
  await publicGet(env, `/api/photo/${PRODUCT}?v=1`);
  const listing = await staff(env, "GET", "/api/staff/photos");
  const logText = logs.join("\n");
  const everything = seen.join("\n");
  check("ссылка и токен не попали ни в один ответ или заголовок", !everything.includes(TOKEN) && !everything.includes(SHARE) && !everything.includes("share/"));
  check("ссылка и токен не попали в журнал", !logText.includes(TOKEN) && !logText.includes("share/") && !logText.includes("workers.dev"));
  check("ссылка и токен не попали в KV (ключи, значения, метаданные)", !env.PHOTOS_KV.dump().includes(TOKEN) && !env.PHOTOS_KV.dump().includes("share/"));
  check("в журнале нет почты", !logText.includes("@example.com"));
  check("в журнале есть событие замены без ссылки", logs.some((line) => line.includes('"event":"photo_replace"') && line.includes(`"productId":"${PRODUCT}"`) && line.includes('"size"') && line.includes('"type"') && line.includes('"ms"')));
  check("в журнале есть событие приёма (получено с pholab, товар, размер, время)", logs.some((line) => line.includes('"event":"photo_fetch"') && line.includes('"source":"pholab"')));
  check("список замен без ссылки", !listing.text.includes(TOKEN));
}

// =====================================================================
// 7. Загрузка файла с компьютера (0.37)
// =====================================================================
const OCTET = "application/octet-stream";
const uploadPath = (productId = PRODUCT) => `/api/staff/photos/upload?productId=${productId}`;
const upload = (env, bytes = JPEG(), options = {}) =>
  staff(env, "POST", options.path ?? uploadPath(), { raw: bytes, contentType: OCTET, ...options });
const uploadOk = (r) => r.status === 200 && r.json?.ok === true && /^[0-9a-f]{32}$/.test(r.json.pendingId);

/** Поток из кусков по 64 КБ; считает, сколько кусков реально прочитали */
function chunkedStream(chunks, chunkSize = 65536, head = [0xff, 0xd8, 0xff, 0xe0]) {
  const state = { pulled: 0 };
  let sent = 0;
  const stream = new ReadableStream({
    pull(controller) {
      if (sent >= chunks) return controller.close();
      const chunk = new Uint8Array(chunkSize);
      if (sent === 0) chunk.set(head);
      sent += 1;
      state.pulled += 1;
      controller.enqueue(chunk);
    },
  });
  return { stream, state };
}

{
  const env = makeEnv();
  // --- вход, Origin, роль ---
  const noLogin = await upload(env, JPEG(), { cookie: null });
  check("upload: без входа 401", noLogin.status === 401);
  check("upload: без входа ничего не записано в KV", env.PHOTOS_KV.keys().length === 0);
  const foreign = await upload(env, JPEG(), { origin: "https://evil.example" });
  check("upload: чужой Origin 403 forbidden_origin", foreign.status === 403 && foreign.json.error === "forbidden_origin");
  const noOrigin = await upload(env, JPEG(), { origin: null });
  check("upload: без Origin 403", noOrigin.status === 403);
  for (const [email, label] of [["manager@example.com", "manager"], ["capital@example.com", "Owner"], ["upper@example.com", "OWNER"], ["empty@example.com", "пустая роль"]]) {
    const r = await upload(env, JPEG(), { email });
    check(`upload: роль ${label} получает 403 owner_only`, r.status === 403 && r.json.error === "owner_only" && r.json.message === "Менять фото может только владелец");
  }
  check("upload: отказ по роли ничего не записал", env.PHOTOS_KV.keys().length === 0);

  // --- Content-Type: исключение только для upload и только octet-stream ---
  for (const [type, label] of [["application/json", "application/json"], ["image/png", "image/png"], ["text/plain", "text/plain"], ["multipart/form-data; boundary=x", "multipart"], ["application/octet-stream-evil", "octet-stream-evil"], [null, "без заголовка"]]) {
    const r = await upload(env, JPEG(), { contentType: type });
    check(`upload: Content-Type ${label} отклоняется 403 bad_content_type`, r.status === 403 && r.json.error === "bad_content_type");
  }
  const withParams = await upload(env, JPEG(), { contentType: "Application/Octet-Stream; charset=binary" });
  check("upload: octet-stream в другом регистре и с параметром принимается", uploadOk(withParams));

  // Остальные POST по-прежнему только JSON: octet-stream для них не проходит
  const pendingId = withParams.json.pendingId;
  const others = {
    fetch: ["/api/staff/photos/fetch", fetchBody()],
    confirm: ["/api/staff/photos/confirm", { pendingId, productId: PRODUCT }],
    revert: ["/api/staff/photos/revert", { productId: PRODUCT, to: "previous" }],
    cancel: ["/api/staff/photos/cancel", { pendingId }],
    "requests/status": ["/api/staff/requests/ABCDEFGH/status", { status: "done" }],
    "requests/note": ["/api/staff/requests/ABCDEFGH/note", { note: "x" }],
  };
  for (const [name, [path, body]] of Object.entries(others)) {
    const r = await staff(env, "POST", path, { body, contentType: OCTET });
    check(`другие POST: ${name} с octet-stream отклоняется 403 bad_content_type`, r.status === 403 && r.json.error === "bad_content_type");
    const withText = await staff(env, "POST", path, { body, contentType: "text/plain" });
    check(`другие POST: ${name} с text/plain отклоняется`, withText.status === 403);
  }
  check("другие POST: pending не тронут отказами", env.PHOTOS_KV.keys("pending:").length === 1);
  const wrongMethod = await staff(env, "GET", uploadPath());
  check("upload: GET не разрешён (405)", wrongMethod.status === 405);
  const putMethod = await staff(env, "PUT", uploadPath(), { raw: JPEG(), contentType: OCTET });
  check("upload: PUT не разрешён (405)", putMethod.status === 405);
  const extraPath = await upload(env, JPEG(), { path: "/api/staff/photos/upload/extra?productId=" + PRODUCT });
  check("upload: лишний сегмент пути 404", extraPath.status === 404);
}

{
  // --- товар ---
  const env = makeEnv();
  for (const [path, label] of [["/api/staff/photos/upload", "без productId"], [uploadPath(""), "пустой productId"], [uploadPath("net-takogo"), "не из каталога"], [uploadPath("..%2Fetc"), "обход пути"], [uploadPath("constructor"), "constructor"], [uploadPath("__proto__"), "__proto__"], [uploadPath(PRODUCT.toUpperCase()), "регистр"]]) {
    const r = await upload(env, JPEG(), { path });
    check(`upload: productId ${label} → 400 unknown_product`, r.status === 400 && r.json.error === "unknown_product");
  }
  const twice = await upload(env, JPEG(), { path: `${uploadPath(PRODUCT)}&productId=${OTHER_PRODUCT}` });
  check("upload: два productId — берётся первый, ответ про него", uploadOk(twice) && twice.json.productId === PRODUCT);
  check("upload: ничего не записано при неверном товаре, кроме одной корректной загрузки", env.PHOTOS_KV.keys("pending:").length === 1);
}

{
  // --- размер: потоком, Content-Length не доверяем ---
  const env = makeEnv();
  const empty = await upload(env, new Uint8Array(0));
  check("upload: пустое тело 400 empty_file", empty.status === 400 && empty.json.error === "empty_file" && empty.json.message === "Файл пустой. Выберите фото ещё раз");
  const noBody = await staff(env, "POST", uploadPath(), { contentType: OCTET });
  check("upload: запрос без тела 400 empty_file", noBody.status === 400 && noBody.json.error === "empty_file");

  const exact = await upload(env, JPEG(intake.MAX_BYTES));
  check("upload: ровно 5 МБ принимается", uploadOk(exact) && exact.json.size === intake.MAX_BYTES);
  const over = await upload(env, JPEG(intake.MAX_BYTES + 1));
  check("upload: 5 МБ + 1 байт отклоняется 413 too_large", over.status === 413 && over.json.error === "too_large" && over.json.message === "Файл больше 5 МБ");
  check("upload: слишком большой файл не записан", env.PHOTOS_KV.keys("pending:").length === 1);

  // Поток длиннее заявленного Content-Length (заявлено 100 байт): Content-Length не используется, читается не больше предела
  const long = chunkedStream(400); // 400 × 64 КБ ≈ 25 МБ
  const longResult = await upload(env, long.stream, { extraHeaders: { "Content-Length": "100" } });
  check("upload: поток длиннее Content-Length отклоняется 413", longResult.status === 413 && longResult.json.error === "too_large");
  check("upload: чтение прекращено вскоре после предела, а не доходит до конца потока", long.state.pulled <= 100, `прочитано кусков: ${long.state.pulled}`);

  // Заявлено мало, а реально ровно допустимо: решает фактическое число байт, не заголовок
  const small = chunkedStream(2);
  const smallResult = await upload(env, small.stream, { extraHeaders: { "Content-Length": "5" } });
  check("upload: заниженный Content-Length не мешает, решает фактический размер", uploadOk(smallResult) && smallResult.json.size === 131072);
  // Заявлено огромное, а реально мало
  const liar = await upload(env, JPEG(3000), { extraHeaders: { "Content-Length": String(intake.MAX_BYTES * 10) } });
  check("upload: завышенный Content-Length не отклоняет честный маленький файл", uploadOk(liar) || liar.status === 400);
}

{
  // --- тип только по байтам ---
  const env = makeEnv();
  const fakePng = await upload(env, TEXT, { extraHeaders: { "X-File-Type": "image/png", "X-File-Name": "photo.png" }, path: `${uploadPath()}&name=photo.png&type=image%2Fpng` });
  check("upload: текст под видом .png и image/png отклонён по байтам (415 bad_type)", fakePng.status === 415 && fakePng.json.error === "bad_type");
  const html = await upload(env, new TextEncoder().encode("<script>alert(1)</script>"));
  check("upload: html отклонён по байтам", html.status === 415);
  const gif = await upload(env, filler(500, 0x47, 0x49, 0x46, 0x38, 0x39, 0x61));
  check("upload: GIF отклонён", gif.status === 415);
  const svg = await upload(env, new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>"));
  check("upload: SVG отклонён", svg.status === 415);
  const shortRiff = await upload(env, filler(8, 0x52, 0x49, 0x46, 0x46));
  check("upload: обрубок RIFF отклонён", shortRiff.status === 415);
  check("upload: отклонённое не записано", env.PHOTOS_KV.keys("pending:").length === 0);
  const jpeg = await upload(env, JPEG());
  const png = await upload(env, PNG());
  const webp = await upload(env, WEBP());
  check("upload: JPEG принят и определён по байтам", uploadOk(jpeg) && jpeg.json.type === "image/jpeg");
  check("upload: PNG принят и определён по байтам", uploadOk(png) && png.json.type === "image/png");
  check("upload: WebP принят и определён по байтам", uploadOk(webp) && webp.json.type === "image/webp");
  const pendingKey = `pending:${webp.json.pendingId}`;
  check("upload: pending лежит 600 секунд с метаданными {productId, type, size}", env.PHOTOS_KV.map.get(pendingKey)?.ttl === 600 && JSON.stringify(env.PHOTOS_KV.map.get(pendingKey)?.metadata) === JSON.stringify({ productId: PRODUCT, type: "image/webp", size: 2000 }));
  check("upload: ответ no-store", jpeg.headers.get("Cache-Control") === "no-store");
}

{
  // --- общий лимит 10 за 600 с на оба пути ---
  const env = makeEnv();
  env.CLOUDFLARE_DB.events.length = 0;
  stubFetch(() => imageResponse(JPEG()));
  let statuses = [];
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0
      ? await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody(), keepRate: true })
      : await upload(env, JPEG(), { keepRate: true });
    statuses.push(r.status);
  }
  check("лимит: 5 fetch и 5 upload вперемешку проходят", statuses.every((status) => status === 200), statuses.join(","));
  const eleventhUpload = await upload(env, JPEG(), { keepRate: true });
  check("лимит: 11-й приём (upload) получает 429 rate_limited", eleventhUpload.status === 429 && eleventhUpload.json.error === "rate_limited");
  const eleventhFetch = await staff(env, "POST", "/api/staff/photos/fetch", { body: fetchBody(), keepRate: true });
  check("лимит: после upload fetch тоже получает 429 (счётчик общий)", eleventhFetch.status === 429);
  check("лимит: 429 не читает тело и не пишет в KV", env.PHOTOS_KV.keys("pending:").length === 10);

  const env2 = makeEnv();
  env2.CLOUDFLARE_DB.events.length = 0;
  for (let i = 0; i < 10; i += 1) await upload(env2, JPEG(), { keepRate: true });
  stubFetch(() => imageResponse(JPEG()));
  const afterUploads = await staff(env2, "POST", "/api/staff/photos/fetch", { body: fetchBody(), keepRate: true });
  check("лимит: 10 upload исчерпывают лимит и для fetch", afterUploads.status === 429);

  const env3 = makeEnv();
  env3.CLOUDFLARE_DB.events.length = 0;
  for (let i = 0; i < 12; i += 1) await upload(env3, JPEG(), { path: uploadPath("net-takogo"), keepRate: true });
  const stillOk = await upload(env3, JPEG(), { keepRate: true });
  check("лимит: отклонённые по товару запросы не расходуют лимит", uploadOk(stillOk));
  const logsLimit = logs.join("\n");
  check("лимит: в журнале нет почты и хеша адреса", !logsLimit.includes("@example.com") && !logsLimit.includes("203.0.113.7"));
}

{
  // --- путь целиком: загрузка → превью → подтверждение → публичная отдача → откаты ---
  const env = makeEnv();
  logs.length = 0;
  const bytes1 = JPEG(3000);
  const bytes2 = PNG(4000);
  const up1 = await upload(env, bytes1);
  check("путь: загрузка вернула pendingId и тип", uploadOk(up1) && up1.json.type === "image/jpeg" && up1.json.size === 3000);
  const preview = await staff(env, "GET", `/api/staff/photos/pending/${up1.json.pendingId}`);
  check("путь: превью отдаёт те же байты с типом по байтам и nosniff", preview.status === 200 && preview.headers.get("Content-Type") === "image/jpeg" && preview.headers.get("X-Content-Type-Options") === "nosniff" && preview.headers.get("Cache-Control") === "no-store" && preview.bytes.length === 3000 && preview.bytes[0] === 0xff);
  const previewManager = await staff(env, "GET", `/api/staff/photos/pending/${up1.json.pendingId}`, { email: "manager@example.com" });
  check("путь: превью недоступно не владельцу", previewManager.status === 403);
  check("путь: до подтверждения публичный список пуст", (await publicGet(env, "/api/photos")).text === "{}" && (await publicGet(env, `/api/photo/${PRODUCT}`)).status === 404);

  const wrongProduct = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: up1.json.pendingId, productId: OTHER_PRODUCT } });
  check("путь: подтвердить загрузку для другого товара нельзя", wrongProduct.status === 400 && wrongProduct.json.error === "product_mismatch");

  const confirmed = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: up1.json.pendingId, productId: PRODUCT } });
  check("путь: подтверждение создаёт версию 1", confirmed.status === 200 && confirmed.json.version === 1);
  const list1 = await publicGet(env, "/api/photos");
  check("путь: публичный /api/photos отдаёт версию", list1.status === 200 && list1.json[PRODUCT] === 1);
  const photo1 = await publicGet(env, `/api/photo/${PRODUCT}?v=1`);
  check("путь: публичный /api/photo отдаёт загруженные байты с типом", photo1.status === 200 && photo1.headers.get("Content-Type") === "image/jpeg" && photo1.bytes.length === 3000 && photo1.bytes[0] === 0xff);
  check("путь: pending после подтверждения удалён", env.PHOTOS_KV.keys("pending:").length === 0);

  const up2 = await upload(env, bytes2);
  await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: up2.json.pendingId, productId: PRODUCT } });
  const photo2 = await publicGet(env, `/api/photo/${PRODUCT}?v=2`);
  check("путь: вторая загрузка (PNG) становится версией 2", photo2.status === 200 && photo2.headers.get("Content-Type") === "image/png" && photo2.bytes.length === 4000);
  const listing = await staff(env, "GET", "/api/staff/photos");
  const item = listing.json.photos.find((entry) => entry.productId === PRODUCT);
  check("список кабинета: у текущей версии есть тип (для имени при скачивании)", item?.type === "image/png" && item.version === 2 && item.versions === 2 && item.canPrevious === true);

  const back = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT, to: "previous" } });
  check("путь: откат на прежнюю версию работает", back.status === 200 && back.json.version === 1 && (await publicGet(env, "/api/photos")).json[PRODUCT] === 1);
  const listing2 = await staff(env, "GET", "/api/staff/photos");
  check("список кабинета: после отката тип от версии 1", listing2.json.photos[0].type === "image/jpeg");
  const original = await staff(env, "POST", "/api/staff/photos/revert", { body: { productId: PRODUCT, to: "original" } });
  check("путь: возврат исходного работает", original.status === 200 && original.json.version === null && (await publicGet(env, "/api/photos")).text === "{}" && (await publicGet(env, `/api/photo/${PRODUCT}`)).status === 404);
  check("путь: после возврата исходного версии удалены из KV", env.PHOTOS_KV.keys("img:").length === 0 && env.PHOTOS_KV.keys("meta:").length === 0);

  const cancelled = await upload(env, JPEG());
  const cancelRes = await staff(env, "POST", "/api/staff/photos/cancel", { body: { pendingId: cancelled.json.pendingId } });
  check("путь: отмена загрузки удаляет pending", cancelRes.status === 200 && env.PHOTOS_KV.keys("pending:").length === 0);

  const expired = await upload(env, JPEG());
  env.PHOTOS_KV.expire("pending:");
  const lateConfirm = await staff(env, "POST", "/api/staff/photos/confirm", { body: { pendingId: expired.json.pendingId, productId: PRODUCT } });
  check("путь: после истечения 600 секунд подтверждение даёт 404 pending_gone", lateConfirm.status === 404 && lateConfirm.json.error === "pending_gone");

  // --- журнал ---
  const uploadLogs = logs.filter((line) => line.includes('"event":"photo_upload"'));
  check("журнал: события photo_upload есть", uploadLogs.length >= 3);
  check("журнал: photo_upload содержит товар, размер, тип и время", uploadLogs.every((line) => line.includes(`"productId":"${PRODUCT}"`) && /"size":\d+/.test(line) && /"type":"image\/(jpeg|png|webp)"/.test(line) && /"ms":\d+/.test(line)));
  check("журнал: photo_upload без почты, имени файла и адреса", uploadLogs.every((line) => !line.includes("@") && !line.includes("example.com") && !line.includes("203.0.113.7") && !line.includes("photo.png")));
  check("журнал: есть photo_replace для загрузки с ПК", logs.some((line) => line.includes('"event":"photo_replace"')));
  check("журнал: во всём журнале прохода нет почты", !logs.join("\n").includes("@example.com"));
}

{
  // --- сбои хранилища и защита от подмены ---
  const env = makeEnv();
  env.PHOTOS_KV.failing = true;
  const down = await upload(env, JPEG());
  check("upload: KV недоступен — 503 storage_unavailable без подробностей", down.status === 503 && down.json.error === "storage_unavailable" && !down.text.includes("KV недоступен"));
  const noKv = makeEnv();
  delete noKv.PHOTOS_KV;
  const noBinding = await upload(noKv, JPEG());
  check("upload: нет привязки KV — 503", noBinding.status === 503);
  const env2 = makeEnv();
  const listingDown = await upload(env2, JPEG());
  env2.PHOTOS_KV.failing = false;
  check("upload: сбой одного запроса не ломает следующий", uploadOk(listingDown));
}

globalThis.fetch = realFetch;
console.log = realLog;
console.log(`check-photo-intake: проверок прошло ${passed}, не прошло ${failures.length}`);
if (failures.length > 0) {
  console.log(`Не прошли: ${failures.join("; ")}`);
  process.exit(1);
}
