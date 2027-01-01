/**
 * Приём фото из pholab (проход 0.36): чистая часть без Env и без сети. Её читают проверки (scripts/check-photo-intake.mjs).
 * Контракт: temp_executive/share_contract_pholab_to_site_2026-12-27.md (раздел «Что обязан сделать сайт»).
 * Ссылку выдачи нигде не возвращаем и не пишем: результаты проверок не содержат её текста.
 */
import { listProductsForOwner } from "../src/data/access";

/** Единственное место, где записан адрес pholab. Если адрес изменится, меняется только эта константа. */
export const ALLOWED_HOST = "pholab.zh-zhanysbayev.workers.dev";
export const SHARE_PATH_PREFIX = "/api/share/";
/** Токен pholab: 32 случайных байта в base64url без «=» = 43 символа */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const MAX_BYTES = 5 * 1024 * 1024;
/** Сколько последних версий фото хранится у товара (старше удаляются) */
export const MAX_VERSIONS = 3;

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

export type ShareCheck = { ok: true; url: string } | { ok: false; reason: "format" | "host" | "scheme" | "port" | "credentials" | "path" | "token" | "extra" };

/**
 * Проверка ссылки выдачи. Хост сравнивается строго (не «заканчивается на», не подстрока): hostname === ALLOWED_HOST.
 * В результате нет текста введённой ссылки; при успехе возвращается адрес для запроса.
 */
export function checkShareUrl(text: unknown): ShareCheck {
  if (typeof text !== "string") return { ok: false, reason: "format" };
  const raw = text.trim();
  if (raw === "" || raw.length > 300) return { ok: false, reason: "format" };
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, reason: "format" };
  }
  if (parsed.protocol !== "https:") return { ok: false, reason: "scheme" };
  if (parsed.username !== "" || parsed.password !== "") return { ok: false, reason: "credentials" };
  if (parsed.hostname !== ALLOWED_HOST) return { ok: false, reason: "host" };
  if (parsed.port !== "") return { ok: false, reason: "port" };
  if (parsed.search !== "" || parsed.hash !== "") return { ok: false, reason: "extra" };
  if (!parsed.pathname.startsWith(SHARE_PATH_PREFIX)) return { ok: false, reason: "path" };
  if (!TOKEN_PATTERN.test(parsed.pathname.slice(SHARE_PATH_PREFIX.length))) return { ok: false, reason: "token" };
  // Запись в исходном тексте должна совпасть с разобранной: так не проходят явный порт :443, обратная косая черта, пробелы и «?» без значения
  const exact = `https://${ALLOWED_HOST}${parsed.pathname}`;
  if (raw !== exact) return { ok: false, reason: "extra" };
  return { ok: true, url: exact };
}

/** Тип по первым байтам: JPEG, PNG, WebP. Заголовку ответа не верим. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return "image/webp";
  }
  return null;
}

export type ReadResult = { ok: true; bytes: Uint8Array } | { ok: false; reason: "too_large" | "no_body" };

/** Читает поток кусками и прекращает, как только набралось больше max. Content-Length не используется. */
export async function readLimited(stream: ReadableStream<Uint8Array> | null, max: number = MAX_BYTES): Promise<ReadResult> {
  if (!stream) return { ok: false, reason: "no_body" };
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      return { ok: false, reason: "too_large" };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}

const PRODUCT_IDS: ReadonlySet<string> = new Set(listProductsForOwner().map((product) => product.id));

/** id есть в каталоге src/data/products.ts (не любая строка) */
export function isProductId(id: unknown): id is string {
  return typeof id === "string" && PRODUCT_IDS.has(id);
}

/** Случайный идентификатор превью: 32 шестнадцатеричных символа */
export function newPendingId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const PENDING_ID_PATTERN = /^[0-9a-f]{32}$/;

// ---------- версии одного товара (чистая логика, KV не трогает) ----------

/** Запись meta:<productId>: next — следующий номер (растёт всегда), versions — до 3 последних, current — действующая (null: виден исходный файл) */
export interface PhotoMeta {
  next: number;
  versions: number[];
  current: number | null;
}

export const EMPTY_META: PhotoMeta = { next: 1, versions: [], current: null };

/** Добавляет новую версию: она становится действующей; всё, что старше трёх последних, попадает в dropped (удалить из KV) */
export function addVersion(meta: PhotoMeta): { meta: PhotoMeta; n: number; dropped: number[] } {
  const n = meta.next;
  const all = [...meta.versions, n];
  const versions = all.slice(-MAX_VERSIONS);
  const dropped = all.slice(0, all.length - versions.length);
  return { meta: { next: n + 1, versions, current: n }, n, dropped };
}

/** «Предыдущая»: версия перед действующей в списке; null — предыдущей нет */
export function previousVersion(meta: PhotoMeta): number | null {
  if (meta.current === null) return null;
  const index = meta.versions.indexOf(meta.current);
  return index > 0 ? meta.versions[index - 1] : null;
}

export function parseMeta(value: unknown): PhotoMeta | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const isNum = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 1;
  if (!isNum(record.next) || !Array.isArray(record.versions) || !record.versions.every(isNum)) return null;
  if (record.current !== null && !isNum(record.current)) return null;
  return { next: record.next, versions: record.versions as number[], current: record.current as number | null };
}
