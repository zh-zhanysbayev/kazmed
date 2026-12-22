/**
 * Вход персонала через Google (проход 6.3): OAuth 2.0 «authorization code» с PKCE, свой код в Worker.
 *   GET  /api/staff/auth/login     — отправляет сотрудника в Google
 *   GET  /api/staff/auth/callback  — возврат из Google: проверка, список staff, сессионная кука
 *   POST /api/staff/auth/logout    — стирает сессионную куку
 * Подпись id_token (JWT) не проверяется: токен получен напрямую от Google по TLS в ответ на запрос с client_secret,
 * это допускает стандарт OpenID Connect (Core, раздел 3.1.3.7, п. 6). Проверяются iss, aud, exp, nonce, email_verified.
 * Секреты (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET) только из env. Адреса Google и адрес возврата — константы.
 * В журнал Worker не пишутся почты, коды, токены и значения секретов.
 */
import { hashIp } from "./request";

export const SITE_ORIGIN = "https://kazmed.zh-zhanysbayev.workers.dev";
/** Единственный адрес возврата, разрешённый в Google Cloud; проверка точная, поэтому не собирается из заголовка Host */
export const REDIRECT_URI = `${SITE_ORIGIN}/api/staff/auth/callback`;
export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const OAUTH_COOKIE_TTL_SECONDS = 600;
export const SESSION_TTL_SECONDS = 8 * 3600;
export const AUTH_LIMIT = 10;
export const AUTH_WINDOW_SECONDS = 600;

const COOKIE_OAUTH = "kazmed_oauth";
const COOKIE_SESSION = "kazmed_staff";

export interface AuthDeps {
  isOwnSite: (request: Request, url: URL) => boolean;
  /** Подставляется в тестах; по умолчанию настоящий fetch */
  fetch?: typeof fetch;
  /** Текущее время в миллисекундах; подставляется в тестах */
  now?: () => number;
}

export interface StaffSession {
  email: string;
  role: string;
}

// ---------- подпись и куки ----------

const encoder = new TextEncoder();

function b64uEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64uDecode(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4);
    return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

function randomToken(bytes: number): string {
  return b64uEncode(crypto.getRandomValues(new Uint8Array(bytes)));
}

function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** Значение для куки: base64url(JSON).base64url(HMAC-SHA256) */
export async function signValue(payload: object, secret: string): Promise<string> {
  const body = b64uEncode(encoder.encode(JSON.stringify(payload)));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body)));
  return `${body}.${b64uEncode(signature)}`;
}

/** Проверка подписи (сравнение постоянного времени делает crypto.subtle.verify) и разбор JSON; иначе null */
export async function verifyValue(value: string | undefined, secret: string): Promise<Record<string, unknown> | null> {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const signature = b64uDecode(parts[1]);
  if (!signature || b64uDecode(parts[0]) === null) return null;
  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), signature, encoder.encode(parts[0]));
  if (!valid) return null;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(b64uDecode(parts[0])!));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Сравнение строк без раннего выхода по первому отличию */
export function safeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a), right = encoder.encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

/** Для http (локальная разработка) — без префикса __Host- и без Secure; определяется по протоколу запроса */
function cookieSettings(url: URL): { secure: boolean; oauth: string; session: string } {
  const secure = url.protocol === "https:";
  const prefix = secure ? "__Host-" : "";
  return { secure, oauth: prefix + COOKIE_OAUTH, session: prefix + COOKIE_SESSION };
}

function buildCookie(name: string, value: string, maxAge: number, sameSite: "Lax" | "Strict", secure: boolean): string {
  return `${name}=${value}; HttpOnly; ${secure ? "Secure; " : ""}SameSite=${sameSite}; Path=/; Max-Age=${maxAge}`;
}

export function readCookie(request: Request, name: string): string | undefined {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return undefined;
}

// ---------- ответы ----------

const PAGE_STYLE =
  "body{font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem;line-height:1.5;color:#111}a{color:#0b5cad}";

/** Страница с фиксированным текстом (в неё не подставляются данные запроса) */
function page(status: number, title: string, message: string, cookies: string[] = []): Response {
  const html =
    `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="robots" content="noindex"><title>${title}</title><style>${PAGE_STYLE}</style></head>` +
    `<body><main><h1>${title}</h1><p>${message}</p><p><a href="/staff">Вернуться в кабинет</a></p></main></body></html>`;
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(html, { status, headers });
}

function jsonResponse(body: unknown, status: number, cookies: string[] = [], extra: Record<string, string> = {}): Response {
  const headers = new Headers({ "Cache-Control": "no-store", ...extra });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return Response.json(body, { status, headers });
}

const FAIL_TITLE = "Не удалось войти";
const FAIL_TEXT = "Попробуйте ещё раз.";

function log(step: string, status: number, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event: "staff_auth", step, status, ...extra }));
}

// ---------- база ----------

export async function findActiveStaff(env: Env, email: string): Promise<StaffSession | null> {
  const row = await env.CLOUDFLARE_DB.prepare("SELECT email, role FROM staff WHERE lower(email) = ?1 AND active = 1")
    .bind(email.toLowerCase())
    .first<{ email: string; role: string }>();
  return row ? { email: row.email.toLowerCase(), role: row.role } : null;
}

/**
 * Сессия сотрудника: подпись и срок куки, затем ПЕРЕПРОВЕРКА в таблице staff (почта есть и active = 1):
 * отключённый сотрудник теряет доступ сразу. Исключение базы пробрасывается вызывающему.
 */
export async function readSession(request: Request, env: Env, url: URL, nowMs: number = Date.now()): Promise<StaffSession | null> {
  if (!env.SESSION_SECRET) return null;
  const payload = await verifyValue(readCookie(request, cookieSettings(url).session), env.SESSION_SECRET);
  if (!payload || payload.t !== "session" || typeof payload.e !== "string" || typeof payload.exp !== "number") return null;
  if (payload.exp <= Math.floor(nowMs / 1000)) return null;
  return findActiveStaff(env, payload.e);
}

/** Не более AUTH_LIMIT обращений к login/callback за AUTH_WINDOW_SECONDS с одного хеша IP; метка «staff|» отделяет их от лимита формы */
async function authRateAllowed(request: Request, env: Env, nowMs: number): Promise<boolean> {
  const db = env.CLOUDFLARE_DB;
  const ipHash = await hashIp(`staff|${request.headers.get("CF-Connecting-IP") ?? "unknown"}`, env.IP_SALT);
  const now = new Date(nowMs);
  const windowStart = new Date(nowMs - AUTH_WINDOW_SECONDS * 1000).toISOString();
  const count = await db
    .prepare("SELECT COUNT(*) AS n FROM rate_events WHERE ip_hash = ?1 AND at > ?2")
    .bind(ipHash, windowStart)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= AUTH_LIMIT) return false;
  await db.batch([
    db.prepare("INSERT INTO rate_events (ip_hash, at) VALUES (?1, ?2)").bind(ipHash, now.toISOString()),
    db.prepare("DELETE FROM rate_events WHERE at < ?1").bind(new Date(nowMs - 2 * 24 * 3600 * 1000).toISOString()),
  ]);
  return true;
}

// ---------- login ----------

async function handleLogin(request: Request, env: Env, url: URL, deps: AuthDeps): Promise<Response> {
  if (request.method !== "GET") return jsonResponse({ ok: false, error: "method_not_allowed" }, 405, [], { Allow: "GET" });
  const nowMs = (deps.now ?? Date.now)();
  const cookies = cookieSettings(url);

  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.SESSION_SECRET || !env.CLOUDFLARE_DB) {
    log("login", 503, { code: "not_configured" });
    return page(503, "Вход не настроен", "Вход через Google пока не настроен.");
  }
  try {
    if (!(await authRateAllowed(request, env, nowMs))) {
      log("login", 429, { code: "rate_limited" });
      return page(429, "Слишком много попыток", "Подождите несколько минут и попробуйте снова.");
    }
  } catch (error) {
    log("login", 503, { code: "db_unavailable", errorType: error instanceof Error ? error.name.slice(0, 40) : typeof error });
    return page(503, FAIL_TITLE, FAIL_TEXT);
  }

  const state = randomToken(32);
  const nonce = randomToken(16);
  const verifier = randomToken(32);
  const challenge = b64uEncode(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
  const cookieValue = await signValue(
    { t: "oauth", s: state, n: nonce, v: verifier, exp: Math.floor(nowMs / 1000) + OAUTH_COOKIE_TTL_SECONDS },
    env.SESSION_SECRET,
  );
  const params: [string, string][] = [
    ["client_id", env.GOOGLE_CLIENT_ID],
    ["redirect_uri", REDIRECT_URI],
    ["response_type", "code"],
    ["scope", "openid email"],
    ["state", state],
    ["nonce", nonce],
    ["code_challenge", challenge],
    ["code_challenge_method", "S256"],
    ["prompt", "select_account"],
  ];
  const location = `${GOOGLE_AUTH_URL}?${params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`;
  log("login", 302);
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      "Cache-Control": "no-store",
      "Set-Cookie": buildCookie(cookies.oauth, cookieValue, OAUTH_COOKIE_TTL_SECONDS, "Lax", cookies.secure),
    },
  });
}

// ---------- callback ----------

type Claims = Record<string, unknown>;

function decodeJwtPayload(token: string): Claims | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const bytes = b64uDecode(parts[1]);
  if (!bytes) return null;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Claims) : null;
  } catch {
    return null;
  }
}

/** Поля id_token по OpenID Connect; возвращает почту в нижнем регистре или код причины (в журнал, не в ответ) */
export function checkClaims(claims: Claims, clientId: string, nonce: string, nowMs: number): { email: string } | { reason: string } {
  if (claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") return { reason: "iss" };
  if (claims.aud !== clientId) return { reason: "aud" };
  if (typeof claims.exp !== "number" || claims.exp <= Math.floor(nowMs / 1000)) return { reason: "exp" };
  if (typeof claims.nonce !== "string" || !safeEqual(claims.nonce, nonce)) return { reason: "nonce" };
  if (claims.email_verified !== true) return { reason: "email_verified" };
  if (typeof claims.email !== "string" || claims.email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(claims.email)) return { reason: "email" };
  return { email: claims.email.toLowerCase() };
}

async function handleCallback(request: Request, env: Env, url: URL, deps: AuthDeps): Promise<Response> {
  if (request.method !== "GET") return jsonResponse({ ok: false, error: "method_not_allowed" }, 405, [], { Allow: "GET" });
  const nowMs = (deps.now ?? Date.now)();
  const doFetch = deps.fetch ?? fetch;
  const cookies = cookieSettings(url);
  const clearOauth = buildCookie(cookies.oauth, "", 0, "Lax", cookies.secure);
  const fail = (code: string, status = 400) => {
    log("callback", status, { code });
    return page(status, FAIL_TITLE, FAIL_TEXT, [clearOauth]);
  };

  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.SESSION_SECRET || !env.CLOUDFLARE_DB) {
    log("callback", 503, { code: "not_configured" });
    return page(503, "Вход не настроен", "Вход через Google пока не настроен.");
  }
  try {
    if (!(await authRateAllowed(request, env, nowMs))) {
      log("callback", 429, { code: "rate_limited" });
      return page(429, "Слишком много попыток", "Подождите несколько минут и попробуйте снова.", [clearOauth]);
    }
  } catch (error) {
    log("callback", 503, { code: "db_unavailable", errorType: error instanceof Error ? error.name.slice(0, 40) : typeof error });
    return page(503, FAIL_TITLE, FAIL_TEXT, [clearOauth]);
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.has("error")) return fail("google_error");
  if (!code || !state) return fail("missing_params");

  const oauth = await verifyValue(readCookie(request, cookies.oauth), env.SESSION_SECRET);
  if (!oauth || oauth.t !== "oauth") return fail("bad_cookie");
  if (typeof oauth.exp !== "number" || oauth.exp <= Math.floor(nowMs / 1000)) return fail("cookie_expired");
  if (typeof oauth.s !== "string" || typeof oauth.n !== "string" || typeof oauth.v !== "string") return fail("bad_cookie");
  if (!safeEqual(state, oauth.s)) return fail("state_mismatch");

  let idToken: unknown;
  try {
    const response = await doFetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
        code_verifier: oauth.v,
      }).toString(),
    });
    if (!response.ok) return fail("token_exchange_failed");
    const data: unknown = await response.json();
    idToken = typeof data === "object" && data !== null ? (data as Record<string, unknown>).id_token : undefined;
  } catch {
    return fail("token_exchange_failed");
  }
  if (typeof idToken !== "string") return fail("no_id_token");

  const claims = decodeJwtPayload(idToken);
  if (!claims) return fail("bad_id_token");
  const checked = checkClaims(claims, env.GOOGLE_CLIENT_ID, oauth.n, nowMs);
  if ("reason" in checked) return fail(`claims_${checked.reason}`);

  let member: StaffSession | null;
  try {
    member = await findActiveStaff(env, checked.email);
  } catch (error) {
    log("callback", 503, { code: "db_unavailable", errorType: error instanceof Error ? error.name.slice(0, 40) : typeof error });
    return page(503, FAIL_TITLE, FAIL_TEXT, [clearOauth]);
  }
  if (!member) {
    log("callback", 403, { code: "not_staff" });
    return page(403, "Нет доступа", "Этот аккаунт не в списке сотрудников.", [clearOauth]);
  }

  const session = await signValue(
    { t: "session", e: member.email, exp: Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS },
    env.SESSION_SECRET,
  );
  log("callback", 302);
  const headers = new Headers({ Location: "/staff", "Cache-Control": "no-store" });
  headers.append("Set-Cookie", buildCookie(cookies.session, session, SESSION_TTL_SECONDS, "Strict", cookies.secure));
  headers.append("Set-Cookie", clearOauth);
  return new Response(null, { status: 302, headers });
}

// ---------- logout ----------

function handleLogout(request: Request, url: URL, deps: AuthDeps): Response {
  if (request.method !== "POST") return jsonResponse({ ok: false, error: "method_not_allowed" }, 405, [], { Allow: "POST" });
  if (!deps.isOwnSite(request, url)) return jsonResponse({ ok: false, error: "forbidden_origin" }, 403);
  const cookies = cookieSettings(url);
  log("logout", 200);
  return jsonResponse({ ok: true }, 200, [buildCookie(cookies.session, "", 0, "Strict", cookies.secure)]);
}

export async function handleStaffAuth(request: Request, env: Env, url: URL, deps: AuthDeps): Promise<Response> {
  switch (url.pathname) {
    case "/api/staff/auth/login":
      return handleLogin(request, env, url, deps);
    case "/api/staff/auth/callback":
      return handleCallback(request, env, url, deps);
    case "/api/staff/auth/logout":
      return handleLogout(request, url, deps);
    default:
      return jsonResponse({ ok: false, error: "not_found" }, 404);
  }
}
