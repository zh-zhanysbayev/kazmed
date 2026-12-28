/** Клиент API кабинета персонала (/api/staff/*). Сессия — HttpOnly-кука, в коде страницы токенов нет. */

export type StaffStatus = "new" | "in_progress" | "done" | "rejected";
export const STAFF_STATUSES: StaffStatus[] = ["new", "in_progress", "done", "rejected"];
export const MAX_STAFF_NOTE = 500;

export interface StaffMe {
  email: string;
  role: string;
}

export interface ListItem {
  public_id: string;
  created_at: string;
  status: StaffStatus;
  priority: number;
  contact_method: string;
  name: string | null;
  items_count: number;
  total_kzt: number;
  note_start: string;
  note_truncated: boolean;
}

export interface ListResult {
  page: number;
  page_size: number;
  total: number;
  has_more: boolean;
  requests: ListItem[];
}

export interface RequestCard {
  request: {
    public_id: string;
    created_at: string;
    status: StaffStatus;
    priority: number;
    source: string;
    contact_method: string;
    contact_value: string;
    name: string | null;
    lang: string;
    currency: string;
    note: string | null;
    context: string[];
    consent_at: string;
    consent_version: string;
  };
  items: { product_id: string; name: string; qty: number; unit_price_kzt: number; line_total_kzt: number }[];
  total_kzt: number;
  events: { at: string; actor: string; type: string; note: string | null }[];
}

/** reason и code есть только у отказов студии (0.38.1): код этапа и числовой код Cloudflare; текста ошибки модели сервер не присылает */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; reason?: string; code?: number };

/** Приём фото из pholab (проход 0.36): ответы /api/staff/photos/* */
export interface PhotoPending {
  pendingId: string;
  productId: string;
  type: string;
  size: number;
}

/** Ответ студии (0.38): превью кладётся в тот же pending, что и загрузка; spent и left — суточный бюджет студии */
export interface StudioResult extends PhotoPending {
  spent: number;
  left: number;
}

/** Ответ проверки (0.39): вердикт посчитал сервер по ответам «да/нет»; answers — по одной записи на каждый вопрос */
export interface CheckAnswer {
  id: string;
  ok: boolean;
  note: string;
}

export interface CheckResult {
  verdict: "pass" | "fail";
  answers: CheckAnswer[];
  spent: number;
  left: number;
}

export interface StudioStatus {
  spent: number;
  cap: number;
  estimate: number;
}

export interface ReplacedPhoto {
  productId: string;
  version: number;
  versions: number;
  canPrevious: boolean;
  /** Тип текущей версии (для имени файла при скачивании); null — не удалось определить */
  type: string | null;
}

async function call<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, { credentials: "same-origin", ...init });
    const body = (await response.json().catch(() => null)) as (Record<string, unknown> & { ok?: boolean; error?: string }) | null;
    if (!response.ok || !body || body.ok !== true) {
      const failure: { ok: false; status: number; error: string; reason?: string; code?: number } = {
        ok: false,
        status: response.status,
        error: typeof body?.error === "string" ? body.error : "failed",
      };
      if (typeof body?.reason === "string") failure.reason = body.reason;
      if (typeof body?.code === "number") failure.code = body.code;
      return failure;
    }
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, status: 0, error: "network" };
  }
}

function post<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return call<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export const staffApi = {
  me: () => call<StaffMe>("/api/staff/me"),
  list: (status: StaffStatus | "", includeSmoke: boolean, page: number) =>
    call<ListResult>(`/api/staff/requests?status=${status}&include_smoke=${includeSmoke ? 1 : 0}&page=${page}`),
  card: (publicId: string) => call<RequestCard>(`/api/staff/requests/${encodeURIComponent(publicId)}`),
  setStatus: (publicId: string, status: StaffStatus) =>
    post<{ status: StaffStatus }>(`/api/staff/requests/${encodeURIComponent(publicId)}/status`, { status }),
  addNote: (publicId: string, note: string) => post<object>(`/api/staff/requests/${encodeURIComponent(publicId)}/note`, { note }),
  logout: () => post<object>("/api/staff/auth/logout", {}),
  photosList: () => call<{ photos: ReplacedPhoto[] }>("/api/staff/photos"),
  photoFetch: (url: string, productId: string) => post<PhotoPending>("/api/staff/photos/fetch", { url, productId }),
  /** Файл с компьютера: сырые байты, Content-Type: application/octet-stream (0.37) */
  photoUpload: (file: File, productId: string) =>
    call<PhotoPending>(`/api/staff/photos/upload?productId=${encodeURIComponent(productId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: file,
    }),
  studioStatus: () => call<StudioStatus>("/api/staff/photos/studio"),
  /** fixIds (0.39): id проваленных вопросов прошлой попытки; сервер сам добавляет к промпту строки исправления */
  studioGenerate: (productId: string, presets: string[], note: string, fixIds: string[] = []) =>
    post<StudioResult>("/api/staff/photos/generate", fixIds.length > 0 ? { productId, presets, note, fixIds } : { productId, presets, note }),
  studioCheck: (productId: string, pendingId: string, presets: string[]) =>
    post<CheckResult>("/api/staff/photos/check", { productId, pendingId, presets }),
  photoConfirm: (pendingId: string, productId: string) =>
    post<{ productId: string; version: number }>("/api/staff/photos/confirm", { pendingId, productId }),
  photoCancel: (pendingId: string) => post<object>("/api/staff/photos/cancel", { pendingId }),
  photoRevert: (productId: string, to: "previous" | "original") => post<object>("/api/staff/photos/revert", { productId, to }),
};

const money = new Intl.NumberFormat("ru-RU");

export function formatKzt(value: number): string {
  return `${money.format(value)} ₸`;
}

/** Время для сотрудников: часовой пояс Казахстана (Алматы) */
export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("ru-RU", {
    timeZone: "Asia/Almaty",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
