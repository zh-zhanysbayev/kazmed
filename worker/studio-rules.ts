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

// ---------- проверка и цепочка (0.39) ----------

/** Единственная модель зрения для проверки. Другие модели запрещены: см. checkCheckRun */
export const CHECK_MODEL = "@cf/google/gemma-4-26b-a4b-it";
/** Оценка нейронов одной проверки: из pholab (режим 3, одна картинка ≈ 90); для двух картинок вживую не измерена */
export const CHECK_NEURONS_ESTIMATE = 90;
/** Предел размера одной картинки для проверки: как в pholab (ANALYZE_MAX_IMAGE_BYTES, там он осторожный и не подтверждён) */
export const CHECK_MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Параметры вызова: как в pholab (чат-формат Gemma 4, мышление выключено); меняются только здесь */
export const CHECK_TEMPERATURE = 0.1;
export const CHECK_MAX_TOKENS = 700;
/** Знаков в фразе модели по одному вопросу */
export const CHECK_NOTE_MAX = 120;
/** Не больше попыток в цепочке «Создать с проверкой» */
export const MAX_CHAIN_ATTEMPTS = 3;
/** Одна попытка цепочки = рисование + проверка */
export const CHAIN_STEP_ESTIMATE = STUDIO_NEURONS_ESTIMATE + CHECK_NEURONS_ESTIMATE;
/** Потолок расхода цепочки для подписи кнопки: 3 × (110 + 90) = 600 */
export const CHAIN_MAX_ESTIMATE = MAX_CHAIN_ATTEMPTS * CHAIN_STEP_ESTIMATE;

/**
 * Общие правила проверки (по-английски). Требования к товару берутся из GENERAL_RULES: это та же константа, что идёт в промпт рисования,
 * поэтому правила рисования и проверки не расходятся.
 */
export const CHECK_RULES =
  "Image 1 is the original product photo. Image 2 is a new picture that must show the same product with only the requested edits. Answer each question strictly from what is visible. Do not guess; if unsure, answer no.";

export interface CheckQuestion {
  id: string;
  /** Подпись вопроса на русском (в кабинете и журнале проверок) */
  labelRu: string;
  /** Вопрос для модели по-английски: «да» всегда означает «всё в порядке» */
  text: string;
  /** Строка исправления для следующей попытки, если на вопрос ответили «нет» */
  fix: string;
}

/**
 * Вопросы автора. ЗДЕСЬ их можно править: добавить вопрос = добавить объект с новым id (латиница, цифры, подчёркивание), русской подписью,
 * английским вопросом, на который «да» значит «всё в порядке», и английской строкой исправления. Вердикт считает код (computeVerdict):
 * «пройдено» только если на все ожидаемые вопросы ответили «да». bg_ok задаётся только при отмеченной правке gray_bg (CHECK_BG_QUESTION).
 */
export const CHECK_QUESTIONS: readonly CheckQuestion[] = [
  {
    id: "same_shape",
    labelRu: "Форма, размер и пропорции те же",
    text: "Are the shape, size and proportions of the product in Image 2 the same as in Image 1?",
    fix: "Keep the exact shape, size and proportions of the product as in the input photo.",
  },
  {
    id: "same_text",
    labelRu: "Надписи, шкалы и цифры читаются и не изменились",
    text: "Are all printed labels, numbers, scale marks and markings on the product in Image 2 readable and unchanged compared with Image 1?",
    fix: "Keep every printed label, number and scale mark exactly as in the input photo.",
  },
  {
    id: "same_parts",
    labelRu: "Число деталей и комплектация те же",
    text: "Does Image 2 show the same number of parts and the same set of items as Image 1, with nothing added and nothing removed?",
    fix: "Keep exactly the same number of parts and items as in the input photo; add nothing and remove nothing.",
  },
  {
    id: "same_color",
    labelRu: "Цвет и материал те же",
    text: "Are the color and the material of the product in Image 2 the same as in Image 1?",
    fix: "Keep the exact color and material of the product as in the input photo.",
  },
  {
    id: "no_extras",
    labelRu: "Нет людей, рук, лишних предметов, текста, водяных знаков и логотипов",
    text: "Is Image 2 free of people, hands, extra objects, added text, watermarks and logos that are not in Image 1?",
    fix: "Do not add people, hands, extra objects, text, watermarks or logos.",
  },
  {
    id: "bg_ok",
    labelRu: "Фон ровный светло-серый",
    text: "Is the background of Image 2 a plain, uniform light gray without gradient or vignette?",
    fix: `Make the background a plain, uniform light gray (${STUDIO_BG}) without gradient or vignette.`,
  },
];

/** Вопрос про фон входит в проверку, только если среди правок отмечен этот пункт студии */
export const CHECK_BG_QUESTION = "bg_ok";
export const CHECK_BG_PRESET = "gray_bg";

/** Известные id вопросов без повторов, в порядке CHECK_QUESTIONS; чужие значения отбрасываются */
export function normalizeCheckIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const wanted = new Set(ids.filter((id): id is string => typeof id === "string"));
  return CHECK_QUESTIONS.filter((question) => wanted.has(question.id)).map((question) => question.id);
}

/** Какие вопросы ждём при данных правках: все, а bg_ok только при отмеченном сером фоне */
export function expectedCheckIds(presetIds: unknown): string[] {
  const grayBg = normalizePresetIds(presetIds).includes(CHECK_BG_PRESET);
  return CHECK_QUESTIONS.filter((question) => question.id !== CHECK_BG_QUESTION || grayBg).map((question) => question.id);
}

/** Текст запроса проверки: CHECK_RULES, затем те же GENERAL_RULES, что идут в рисование, затем вопросы и формат ответа */
export function buildCheckPrompt(questionIds: unknown): string {
  const ids = normalizeCheckIds(questionIds);
  const lines = ids.map((id, index) => {
    const question = CHECK_QUESTIONS.find((item) => item.id === id);
    return `${index + 1}. [${id}] ${question?.text ?? ""}`;
  });
  return [
    CHECK_RULES,
    `Requirements the new picture had to follow: ${GENERAL_RULES}`,
    "Questions:",
    ...lines,
    'Reply with JSON only, without markdown: {"answers":[{"id":"<question id>","ok":true,"note":"<one short sentence>"}]}. Give exactly one entry for every question id above. Set ok to true only for a clear yes, otherwise false.',
  ].join("\n");
}

export interface CheckAnswer {
  id: string;
  ok: boolean;
  note: string;
}

/** Фраза модели: управляющие символы убраны, пробелы схлопнуты, не длиннее CHECK_NOTE_MAX */
export function cleanCheckNote(note: unknown): string {
  if (typeof note !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return note.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, CHECK_NOTE_MAX).trim();
}

/**
 * Разбор ответа модели: {answers:[{id, ok, note}]}. Не JSON, пусто, нет списка answers или ни одного пригодного ответа: null (этап check_parse).
 * Строгие правила для каждой записи: id известный (чужие отбрасываются), ok только булево (иначе запись отбрасывается), повтор id — берётся первая запись.
 * Поле verdict у модели, если оно есть, не читается: вердикт считает код (computeVerdict).
 */
export function parseCheckAnswer(raw: unknown): CheckAnswer[] | null {
  if (typeof raw !== "string") return null;
  let text = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
  if (fenced) text = fenced[1];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      parsed = JSON.parse(text.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const list = (parsed as { answers?: unknown }).answers;
  if (!Array.isArray(list)) return null;
  const known = new Set(CHECK_QUESTIONS.map((question) => question.id));
  const seen = new Set<string>();
  const answers: CheckAnswer[] = [];
  for (const entry of list) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) continue;
    const { id, ok, note } = entry as { id?: unknown; ok?: unknown; note?: unknown };
    if (typeof id !== "string" || !known.has(id) || seen.has(id) || typeof ok !== "boolean") continue;
    seen.add(id);
    answers.push({ id, ok, note: cleanCheckNote(note) });
  }
  return answers.length > 0 ? answers : null;
}

export interface CheckVerdict {
  verdict: "pass" | "fail";
  /** По одной записи на каждый ожидаемый вопрос, в порядке CHECK_QUESTIONS; без ответа = «нет» */
  answers: CheckAnswer[];
  failedIds: string[];
}

/** Вердикт считает код: «пройдено» только если ВСЕ ожидаемые вопросы получили «да»; пропущенный вопрос = «нет»; пустой список ожидаемых = не пройдено */
export function computeVerdict(answers: readonly CheckAnswer[], expectedIds: readonly string[]): CheckVerdict {
  const wanted = new Set(expectedIds);
  const byId = new Map<string, CheckAnswer>();
  for (const answer of answers) if (wanted.has(answer.id) && !byId.has(answer.id)) byId.set(answer.id, answer);
  const result: CheckAnswer[] = CHECK_QUESTIONS.filter((question) => wanted.has(question.id)).map((question) => {
    const given = byId.get(question.id);
    return given ? { id: question.id, ok: given.ok === true, note: given.note } : { id: question.id, ok: false, note: "" };
  });
  const failedIds = result.filter((answer) => !answer.ok).map((answer) => answer.id);
  return { verdict: result.length > 0 && failedIds.length === 0 ? "pass" : "fail", answers: result, failedIds };
}

/** Готовые английские строки исправления для проваленных вопросов (известные id, порядок CHECK_QUESTIONS) */
export function buildFixLines(failedIds: unknown): string[] {
  return normalizeCheckIds(failedIds).map((id) => CHECK_QUESTIONS.find((question) => question.id === id)?.fix ?? "");
}

/** Промпт следующей попытки: исходный промпт целиком (общие правила первыми, строка автора на месте) + строки исправления. Модель не вызывается */
export function nextAttemptPrompt(basePrompt: string, failedIds: unknown): string {
  const lines = buildFixLines(failedIds).filter((line) => line !== "");
  if (lines.length === 0) return basePrompt;
  return [basePrompt, "Corrections after the previous attempt (they never override the rules above):", ...lines].join("\n");
}

export type ChainReason = "next" | "passed" | "max_attempts" | "budget";

/**
 * Продолжать ли цепочку: attempts — вердикты уже сделанных попыток по порядку, spent — потрачено за сутки.
 * Останавливается: последняя попытка пройдена; сделано MAX_CHAIN_ATTEMPTS; на ещё одну попытку (рисование + проверка) не хватает суточного бюджета.
 */
export function chainPlan(attempts: readonly ("pass" | "fail")[], spent: number): { next: boolean; reason: ChainReason } {
  if (attempts.length > 0 && attempts[attempts.length - 1] === "pass") return { next: false, reason: "passed" };
  if (attempts.length >= MAX_CHAIN_ATTEMPTS) return { next: false, reason: "max_attempts" };
  if (!studioBudgetAllows(spent, CHAIN_STEP_ESTIMATE)) return { next: false, reason: "budget" };
  return { next: true, reason: "next" };
}

/** Какую попытку открыть в конце: первую прошедшую, иначе последнюю; пусто = -1 */
export function pickAttempt(verdicts: readonly ("pass" | "fail")[]): number {
  const firstPass = verdicts.indexOf("pass");
  return firstPass >= 0 ? firstPass : verdicts.length - 1;
}

/** Защита от ошибки в коде: только Gemma 4 26B A4B и только оценка до STUDIO_MAX_ESTIMATE; иначе проверка запрещена */
export function checkCheckRun(model: string, estimate: number): boolean {
  return model === CHECK_MODEL && Number.isFinite(estimate) && estimate > 0 && estimate <= STUDIO_MAX_ESTIMATE;
}

/** Этапы проверки (поле reason ответа и журнала); списание бюджета только перед model_call */
export const CHECK_STAGES = [
  "ai_binding",
  "source",
  "pending_read",
  "check_input_too_large",
  "build_input",
  "model_call",
  "model_output_shape",
  "check_parse",
] as const;
export type CheckStage = (typeof CHECK_STAGES)[number];

/** Текст ответа чат-модели: choices[0].message.content (строка или список частей с text) или строка response; иначе null */
export function extractReplyText(reply: unknown): string | null {
  if (typeof reply !== "object" || reply === null) return null;
  const record = reply as { choices?: unknown; response?: unknown };
  if (Array.isArray(record.choices)) {
    const message = (record.choices[0] as { message?: { content?: unknown } } | undefined)?.message;
    const content = message?.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content.map((part) => (typeof part === "object" && part !== null && typeof (part as { text?: unknown }).text === "string" ? (part as { text: string }).text : "")).join("");
    }
    return null;
  }
  return typeof record.response === "string" ? record.response : null;
}
