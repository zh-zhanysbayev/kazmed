/**
 * Студия фото (проход 0.38): общие правила для любого товара и список правок. Файл без импортов:
 * его читают worker (маршрут generate), проверки (scripts/check-photo-intake.mjs) и дальше кнопка «Проверить» (0.39).
 * Тексты для модели только по-английски; русские подписи кнопок лежат в src/lib/staff-texts.ts.
 * Правила для любого товара не зависят от выбранных правок: они всегда идут первыми и в итоговом промпте стоят ровно один раз.
 */

/** Фон «светло-серый»: один цвет на всю студию (как в принятой вырезке); меняется только здесь */
export const STUDIO_BG = "#BEBEBE";

/** Единственная модель студии (Workers AI). Другие модели запрещены: см. checkStudioRun */
export const STUDIO_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
/** Размер результата (кратно 16, формат 4:3 как у фото каталога 1200x900 и как в pholab) */
export const STUDIO_OUTPUT_WIDTH = 1024;
export const STUDIO_OUTPUT_HEIGHT = 768;

/** Оценка нейронов за запуск: замер pholab 109,55 (2026-12-26), округлено вверх */
export const STUDIO_NEURONS_ESTIMATE = 110;
/** Запуск дороже этого числа студия не выполняет вообще (в pholab такой запуск требует подтверждения) */
export const STUDIO_MAX_ESTIMATE = 500;
/** Суточный бюджет студии; общий лимит Cloudflare 10 000 в день делят консультант, pholab и тесты. Поднимем в 0.40 под турнир */
export const STUDIO_DAILY_CAP = 3000;
/** Строка автора: не длиннее */
export const STUDIO_NOTE_MAX = 300;

export const GENERAL_RULES =
  "This is a product photo for a medical supplies wholesale catalog. Keep the product exactly as in the input photo: same shape, size, proportions, color, material, number of items, packaging, printed text, labels, scales, markings, logos and buttons. Do not add, remove or restyle any part of the product. Do not add people, faces, hands, extra objects, text, watermarks or logos. Do not change the camera angle or the crop. Output one photorealistic image.";

export interface StudioPreset {
  id: string;
  /** Подпись кнопки на русском (в кабинете берётся из staff-texts.ts; здесь для проверок и журнала) */
  labelRu: string;
  prompt: string;
}

export const STUDIO_PRESETS: readonly StudioPreset[] = [
  {
    id: "gray_bg",
    labelRu: "Светло-серый фон",
    prompt: `Replace the background with a plain, uniform light gray (${STUDIO_BG}) studio background without gradient or vignette; keep a soft natural contact shadow under the product.`,
  },
  {
    id: "no_glare",
    labelRu: "Убрать блики",
    prompt: "Reduce specular glare and hot reflections on glossy surfaces; keep the material, color and shape unchanged.",
  },
  {
    id: "even_light",
    labelRu: "Выровнять свет",
    prompt: "Even out the lighting: soft uniform light, slightly lift deep shadows, avoid blown highlights; keep the true colors of the product.",
  },
  {
    id: "clean_debris",
    labelRu: "Убрать мелкий мусор",
    prompt:
      "Remove small unrelated debris, dust, stains and marks from the background and surfaces around the product; never remove any part, label, marking or scale of the product itself.",
  },
];

/** Известные id правок без повторов, в порядке списка STUDIO_PRESETS (не в порядке присылки); чужие значения отбрасываются */
export function normalizePresetIds(presetIds: unknown): string[] {
  if (!Array.isArray(presetIds)) return [];
  const wanted = new Set(presetIds.filter((id): id is string => typeof id === "string"));
  return STUDIO_PRESETS.filter((preset) => wanted.has(preset.id)).map((preset) => preset.id);
}

/** Строка автора: только текст, пробелы и переводы строк схлопнуты, управляющие символы убраны, не длиннее STUDIO_NOTE_MAX */
export function cleanStudioNote(note: unknown): string {
  if (typeof note !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return note.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, STUDIO_NOTE_MAX).trim();
}

/** Есть ли что делать: хотя бы одна известная правка или непустая строка автора */
export function hasStudioEdits(presetIds: unknown, note: unknown): boolean {
  return normalizePresetIds(presetIds).length > 0 || cleanStudioNote(note) !== "";
}

/**
 * Итоговый промпт: GENERAL_RULES (всегда первыми, один раз) + отмеченные правки + строка автора (всегда после общих правил и их не отменяет).
 * Без правок и без строки возвращает только общие правила; отказ «Выберите правку или напишите свою» делает маршрут через hasStudioEdits.
 */
export function buildStudioPrompt(presetIds: unknown, note?: unknown): string {
  const parts = [GENERAL_RULES];
  for (const id of normalizePresetIds(presetIds)) {
    const preset = STUDIO_PRESETS.find((item) => item.id === id);
    if (preset) parts.push(preset.prompt);
  }
  const own = cleanStudioNote(note);
  if (own !== "") parts.push(`Extra request from the catalog editor (it never overrides the rules above): ${own}`);
  return parts.join("\n");
}

/** Защита от ошибки в коде: только klein 4B и только оценка до STUDIO_MAX_ESTIMATE; иначе запуск запрещён */
export function checkStudioRun(model: string, estimate: number): boolean {
  return model === STUDIO_MODEL && Number.isFinite(estimate) && estimate > 0 && estimate <= STUDIO_MAX_ESTIMATE;
}

/** Решение по суточному бюджету: можно ли запускать, если уже потрачено spent */
export function studioBudgetAllows(spent: number, estimate: number = STUDIO_NEURONS_ESTIMATE, cap: number = STUDIO_DAILY_CAP): boolean {
  return Number.isFinite(spent) && spent >= 0 && spent + estimate <= cap;
}

/** Ключ суточного счётчика в KV: дата по UTC (сброс совпадает с суточным сбросом Cloudflare в 00:00 UTC) */
export function studioBudgetKey(nowMs: number): string {
  return `studio:neurons:${new Date(nowMs).toISOString().slice(0, 10)}`;
}

// ---------- диагностика сбоев (0.38.1) ----------

/**
 * Этапы запуска студии. В ответ 502 уходит только код этапа (поле reason): по нему видно, где остановилось, без текста ошибки модели.
 * Бюджет списывается только перед этапом model_call: ai_binding, source и build_input бюджет не тратят; model_call и всё после него тратят.
 */
export const STUDIO_STAGES = [
  "ai_binding",
  "source",
  "build_input",
  "model_call",
  "model_output_shape",
  "decode",
  "type",
  "size",
  "pending_write",
] as const;
export type StudioStage = (typeof STUDIO_STAGES)[number];

/** Сколько знаков сокращённого сообщения ошибки допускается в журнале */
export const STUDIO_LOG_MESSAGE_MAX = 200;

/**
 * Сокращённое сообщение ошибки для журнала: пробелы схлопнуты, адреса (URL), почта, длинные цепочки base64 и hex заменены на «…»,
 * переданные фрагменты (промпт, строка автора) вырезаны, не длиннее STUDIO_LOG_MESSAGE_MAX знаков.
 */
export function sanitizeErrorMessage(raw: unknown, redact: readonly string[] = []): string {
  let text = typeof raw === "string" ? raw : "";
  for (const part of redact) {
    if (part.length >= 6) text = text.split(part).join("…");
  }
  text = text
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "…")
    .replace(/\S+@\S+/g, "…")
    .replace(/[A-Za-z0-9+/_-]{32,}={0,2}/g, "…")
    .replace(/\s+/g, " ")
    .trim();
  return text.slice(0, STUDIO_LOG_MESSAGE_MAX);
}

/** Числовой код ошибки Cloudflare (например 3036): из поля code или из начала сообщения вида «AiError: 3036: …»; иначе null */
export function extractCfCode(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const direct = (error as { code?: unknown }).code;
  if (typeof direct === "number" && Number.isInteger(direct) && direct >= 1000 && direct <= 9999) return direct;
  if (typeof direct === "string" && /^\d{4}$/.test(direct)) return Number(direct);
  const message = (error as { message?: unknown }).message;
  const match = typeof message === "string" ? /^\s*(?:[A-Za-z]*Error:?\s*)?(?:ERROR\s+)?(\d{4})\b/i.exec(message) : null;
  return match ? Number(match[1]) : null;
}

/** Безопасное имя ошибки: только буквы, цифры, точка, подчёркивание, знак доллара; не длиннее 40 */
export function safeErrorName(error: unknown): string {
  if (!(error instanceof Error)) return typeof error;
  const name = error.name.replace(/[^\w.$-]/g, "").slice(0, 40);
  return name === "" ? "Error" : name;
}

export interface ModelOutputShape {
  /** null, string, array, uint8array, arraybuffer, stream, object, number, boolean, undefined */
  type: string;
  /** Имена ключей объекта ответа (не значения): до 10, каждое до 30 знаков */
  keys?: string[];
  /** Тип поля image и длина, если это строка */
  imageType?: string;
  imageLength?: number;
  /** Длина строки или число байтов самого ответа */
  length?: number;
}

/** Форма ответа модели без содержимого: тип, имена ключей, длины. Картинка и текст ответа сюда не попадают */
export function describeModelOutput(value: unknown): ModelOutputShape {
  if (value === null) return { type: "null" };
  if (value === undefined) return { type: "undefined" };
  if (typeof value === "string") return { type: "string", length: value.length };
  if (Array.isArray(value)) return { type: "array", length: value.length };
  if (value instanceof Uint8Array) return { type: "uint8array", length: value.byteLength };
  if (value instanceof ArrayBuffer) return { type: "arraybuffer", length: value.byteLength };
  if (typeof ReadableStream !== "undefined" && value instanceof ReadableStream) return { type: "stream" };
  if (typeof value !== "object") return { type: typeof value };
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .slice(0, 10)
    .map((key) => (/^[\w$-]{1,30}$/.test(key) ? key : "?"));
  const image = record.image;
  const shape: ModelOutputShape = { type: "object", keys, imageType: image === null ? "null" : Array.isArray(image) ? "array" : typeof image };
  if (typeof image === "string") shape.imageLength = image.length;
  return shape;
}
