// Событие журнала «consult» (0.52): одна чистая функция без env и сети, чтобы её можно было проверить без запуска воркера.
// В событие не попадают текст вопроса и ответа, названия товаров, аргументы функций, IP, контакты, содержимое заявки
// и история разговора (только её длина). Аргументы функций: только вид (argsKind), как и раньше.

export type ConsultOutcome = "ok" | "not_found" | "rate_limited" | "model_timeout" | "model_error" | "bad_output";

/** Накопитель по одному вопросу: сколько раз обращались к модели и сколько токенов она насчитала (если отдаёт usage) */
export interface ModelMeter {
  /** Обращений к модели начато (считается до ответа: таймаут и ошибка тоже учитываются) */
  steps: number;
  /** Обращений, на которые модель ответила */
  answered: number;
  /** Ответов, в которых был usage с числами */
  usageSeen: number;
  tokensIn: number;
  tokensOut: number;
}

export const newMeter = (): ModelMeter => ({ steps: 0, answered: 0, usageSeen: 0, tokensIn: 0, tokensOut: 0 });

/** Добавляет usage одного ответа; нет usage или числа не конечные: ответ считается без usage, нулей не подставляется */
export function addUsage(meter: ModelMeter, usage: unknown): void {
  meter.answered += 1;
  if (typeof usage !== "object" || usage === null) return;
  const { prompt_tokens: input, completion_tokens: output } = usage as Record<string, unknown>;
  if (typeof input !== "number" || typeof output !== "number" || !Number.isFinite(input) || !Number.isFinite(output)) return;
  meter.usageSeen += 1;
  meter.tokensIn += input;
  meter.tokensOut += output;
}

/** Исход по тексту ошибки цепочки: таймаут, неверный вывод модели, всё остальное (отказ модели, квота, неверные аргументы) */
export function outcomeOfError(reason: string): "model_timeout" | "model_error" | "bad_output" {
  if (reason === "model_timeout") return "model_timeout";
  if (reason === "model_bad_output") return "bad_output";
  return "model_error";
}

export interface ConsultLogInput {
  status: number;
  outcome: ConsultOutcome;
  lang: string;
  /** Длина вопроса (не сам вопрос) */
  length: number;
  /** Длина истории разговора (не сама история) */
  history?: number;
  /** Только имя и успех: аргументы, резюме и результаты в журнал не идут */
  calls: { name: string; ok: boolean }[];
  argsKind: string[];
  ms: number;
  trace: Record<string, unknown>;
  meter: ModelMeter;
  dataMode: "demo_visible" | "real_only";
  /** Поля отказа (code, aiCode, errorType, error): как в прежнем журнале */
  extra?: Record<string, unknown>;
}

/** Короткое событие для отказа по частоте (429): модель не вызывалась, функций нет */
export interface RateLimitedLogInput {
  lang: string;
  length: number;
  dataMode: "demo_visible" | "real_only";
}

export function buildRateLimitedLog(input: RateLimitedLogInput): Record<string, unknown> {
  return { event: "consult", status: 429, lang: input.lang, length: input.length, outcome: "rate_limited", data_mode: input.dataMode };
}

export function buildConsultLog(input: ConsultLogInput): Record<string, unknown> {
  const { calls, meter } = input;
  const usage =
    meter.usageSeen === 0
      ? { usage: "n/a" }
      : {
          tokens_in: meter.tokensIn,
          tokens_out: meter.tokensOut,
          // Часть ответов пришла без usage: суммы неполные
          ...(meter.usageSeen < meter.answered ? { usage: "partial" } : {}),
        };
  return {
    event: "consult",
    status: input.status,
    lang: input.lang,
    length: input.length,
    ...(input.history !== undefined ? { history: input.history } : {}),
    calls: calls.map((call) => call.name),
    argsKind: input.argsKind,
    ms: input.ms,
    ...input.trace,
    ...(input.extra ?? {}),
    outcome: input.outcome,
    steps: meter.steps,
    ...usage,
    searched: calls.filter((call) => call.name === "find_products").length,
    calc: calls.some((call) => call.name === "calculate_total" && call.ok),
    request: calls.some((call) => call.name === "prepare_request" && call.ok),
    tools_failed: calls.filter((call) => !call.ok).length,
    data_mode: input.dataMode,
  };
}
