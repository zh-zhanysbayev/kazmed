/**
 * Воркер KazMed: POST /api/consult (консультант с тремя функциями), GET /api/rates (курсы НБ РК для сайта),
 * GET /api/contacts (контакты персонала из секретов; проход 6.4а),
 * POST /api/request (запрос к персоналу, база D1; worker/request.ts),
 * /api/staff/* (вход персонала через Google и API кабинета; worker/staff-auth.ts, worker/staff.ts) и страница /staff.
 * Остальные адреса отдаёт статика.
 */

import { staffContacts } from "../src/data/contacts";
import { dataMode } from "../src/data/access";
import { isCurrency, type Currency } from "../src/data/currency";
import type { Lang } from "../src/i18n/lang";
import { REPLY_LANGUAGE_NOTE, withLanguageRule, withReplyLanguage } from "./answer-language";
import { buildSystemPrompt } from "./catalog-hint";
import { addUsage, buildConsultLog, buildRateLimitedLog, newMeter, outcomeOfError, type ModelMeter } from "./consult-log";
import { DEEPEN_INSTRUCTION, NOT_FOUND_ANSWER, pickCards } from "./cards";
import {
  buildContextNote,
  fitHistoryToModel,
  MAX_BODY_BYTES_WITH_HISTORY,
  parseHistory,
  type TurnResult,
} from "./consult-memory";
import { getSiteRates } from "./currency";
import { handleDraftRecalc } from "./draft";
import { isOwnSite } from "./origin";
import { handlePublicPhotos } from "./photo-intake-api";
import { handleStaffRequest } from "./request";
import { handleStaff } from "./staff-routes";
import {
  parseArguments,
  parseMarkupCalls,
  stripChannelMarkup,
  TOOL_MARKUP,
  type ArgsKind,
  type ParsedArgs,
} from "./model-output";
import { runTool, toolDefinitions, type CallMeta } from "./tools";
import type { HistoryMessage } from "../src/lib/consult-history";

const MODEL = "@cf/google/gemma-4-26b-a4b-it";
/** Модели для сравнения: выбираются параметром ?model=, только на localhost */
const LOCAL_MODELS = [MODEL, "@cf/qwen/qwen3.8-27b", "@cf/zai-org/glm-4.7-flash"];
/** Отличия параметров обращения по моделям */
const MODEL_PARAMS: Record<string, object> = {
  // Без «размышлений»: иначе они съедают лимит токенов и время
  "@cf/google/gemma-4-26b-a4b-it": { chat_template_kwargs: { enable_thinking: false } },
};
const MAX_MODEL_CALLS = 3;
const MAX_TOOL_CALLS = 6;
const MODEL_TIMEOUT_MS = 20_000;
/** Общий предел на всю цепочку обращений; меньше клиентского таймаута 35 с */
const CHAIN_TIMEOUT_MS = 28_000;
const MAX_TOKENS = 400;
const MAX_QUESTION_LENGTH = 500;
/** Тело запроса без history; с history предел выше (MAX_BODY_BYTES_WITH_HISTORY): 12 реплик по 1500 знаков в 8 КБ не помещаются */
const MAX_BODY_BYTES = 8_192;
const RATE_LIMIT = 6;
const RATE_PERIOD_SECONDS = 60;
/** Сколько браузер держит ответ /api/rates: курс меняется раз в сутки, после полуночи устаревает не дольше 10 минут */
const RATES_MAX_AGE_SECONDS = 600;

const SYSTEM_PROMPT = [
  "Ты представляешься консультантом витрины KazMed — интернет-витрины медицинских товаров с доставкой под заказ, где товары размещают производители и посредники, а покупатель договаривается с продавцом напрямую.",
  "Отвечай на языке вопроса, коротко: не больше 4–5 предложений, обычным текстом.",
  "Цены называй только ориентировочными. Данных о наличии и остатках на складе нет: не пиши «в наличии» и «есть на складе», не называй количество на складе; о товаре из каталога говори «есть в каталоге».",
  "Бонусы, сроки и доставку называй только из результата calculate_total; чего там нет, не обещай. Скидок сейчас нет: не обещай и не упоминай их.",
  "Товары, цены и суммы бери только из функций и сам не считай; если подходящего товара нет, так и скажи. Состав набора или комплекта называй только из описания товара; если состава там нет, скажи «состава в каталоге нет», а число в коробке не выдавай за состав.",
  "Если клиент спрашивает о товаре, даже одним-двумя словами или на другом языке, сначала вызови find_products сразу для каждого названного товара, в одном обращении (названия в каталоге есть на русском, казахском и английском), а потом отвечай; «такого нет» без поиска не говори.",
  "Заказ на сайте не оформляется, поэтому не предлагай «оформить заказ».",
  "Ты не передаёшь запросы персоналу и не обещаешь этого; контакты и график называй только из результата get_working_hours, а если она не вызвана, контактов не называй.",
  "Если количество названо не в единице продажи товара (поле sale_unit в order_rule), спроси, сколько нужно в этой единице, а пока клиент не подтвердил количество, calculate_total не вызывай.",
  "Если у товара есть варианты (поле variants в результате find_products) и клиент не назвал вариант, перечисли варианты с ценами и спроси, какой нужен; в calculate_total и prepare_request передавай variantId выбранного варианта.",
  "Если часть запроса найдена, а часть нет, в тексте назови найденное (название и цену из результата find_products) и «нет» говори только о ненайденной части; текст не должен противоречить найденным товарам.",
  "Если нашёлся близкий, но не тот товар, одной фразой скажи, чем он отличается от просимого, и назови его цену из результата.",
  "О прежних поисках, повторах и ошибках поиска не упоминай: отвечай только по итогу.",
  "prepare_request только готовит черновик заявки: отправляет заявку человек кнопкой под ответом, ты её не отправляешь и не говоришь, что она отправлена.",
].join(" ");

interface ToolCall {
  id: string;
  type: "function";
  /** Должно быть JSON-строкой, но модель присылает и объект, и обрывок, и пустоту */
  function: { name: string; arguments: unknown };
}

interface ModelMessage {
  content?: string | null;
  tool_calls?: ToolCall[] | null;
}

interface CallLogEntry {
  name: string;
  arguments: unknown;
  ok: boolean;
  summary: string;
  meta: CallMeta;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

/** Подмена модели для локального сравнения. На других хостах параметр не читается. */
function pickModel(url: URL): string {
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") return MODEL;
  const requested = url.searchParams.get("model");
  return requested !== null && LOCAL_MODELS.includes(requested) ? requested : MODEL;
}

/** Запасной счётчик, если биндинга нет. Слабый: живёт в памяти одного экземпляра воркера. */
const memoryHits = new Map<string, number[]>();

function memoryLimit(key: string): boolean {
  const now = Date.now();
  const recent = (memoryHits.get(key) ?? []).filter((time) => now - time < RATE_PERIOD_SECONDS * 1000);
  if (memoryHits.size > 1000) memoryHits.clear();
  const allowed = recent.length < RATE_LIMIT;
  if (allowed) recent.push(now);
  memoryHits.set(key, recent);
  return allowed;
}

async function withinRateLimit(request: Request, env: Env): Promise<boolean> {
  const key = request.headers.get("CF-Connecting-IP") ?? "unknown";
  try {
    if (env.CONSULT_LIMITER) return (await env.CONSULT_LIMITER.limit({ key })).success;
  } catch (error) {
    console.error(JSON.stringify({ event: "rate_limit_binding_failed", error: String(error) }));
  }
  return memoryLimit(key);
}

interface ConsultInput {
  question: string;
  lang: Lang;
  /** Пояс браузера; проверяется в функции графика, неверный не считается ошибкой запроса */
  tz?: string;
  /** Валюта, выбранная на сайте; неверная игнорируется, как отсутствующая */
  currency?: Currency;
  /** Прошлые реплики диалога (память страницы): до 12, проверены и обрезаны в parseHistory */
  history?: HistoryMessage[];
}

async function readInput(request: Request): Promise<ConsultInput | { error: string }> {
  const tooLarge = { error: "Слишком большое тело запроса" };
  const declared = Number(request.headers.get("Content-Length") ?? 0);
  if (declared > MAX_BODY_BYTES_WITH_HISTORY) return tooLarge;

  let body: unknown;
  let big = declared > MAX_BODY_BYTES;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES_WITH_HISTORY) return tooLarge;
    big = big || text.length > MAX_BODY_BYTES;
    body = JSON.parse(text);
  } catch {
    // Тело больше прежнего предела, но не JSON: прежний ответ «слишком большое», history в нём доказать нельзя
    return big ? tooLarge : { error: "Тело запроса должно быть JSON" };
  }

  // Больше 8 КБ допустимо только с полем history; без него поведение прежнее
  if (big && !(typeof body === "object" && body !== null && !Array.isArray(body) && "history" in body)) return tooLarge;

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { error: "Ожидается объект { question, lang }" };
  }
  const { question, lang, tz, currency, history, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return { error: "Лишние поля: допустимы только question, lang, tz и currency" };
  if (lang !== "ru" && lang !== "kk" && lang !== "en") return { error: "lang должен быть ru, kk или en" };
  if (typeof question !== "string" || question.trim() === "") return { error: "question должен быть непустой строкой" };
  if (question.length > MAX_QUESTION_LENGTH) {
    return { error: `Вопрос длиннее ${MAX_QUESTION_LENGTH} символов` };
  }
  const parsedHistory = "history" in body ? parseHistory(history) : undefined;
  if (parsedHistory && "error" in parsedHistory) return { error: parsedHistory.error };
  return {
    question: question.trim(),
    lang,
    ...(typeof tz === "string" ? { tz } : {}),
    ...(isCurrency(currency) ? { currency } : {}),
    ...(parsedHistory ? { history: parsedHistory.history } : {}),
  };
}

type ErrorCode = "model_timeout" | "invalid_tool_args" | "quota" | "model_bad_output" | "upstream_error";

/**
 * Причина отказа по тексту ошибки. Ошибка env.AI.run начинается с внутреннего кода: "8007: {...}".
 * 3036 (HTTP 429) - исчерпан суточный бесплатный лимит Workers AI:
 * https://developers.cloudflare.com/workers-ai/platform/errors/ (проверено 2026-12-21).
 * 8007 в этой таблице нет; получен этим воркером 2026-12-21 с текстом "function.arguments must be valid JSON".
 * aiCode - только число из начала текста, для лога.
 */
function classifyError(reason: string): { code: ErrorCode; aiCode: number | null } {
  const found = /^(?:[A-Za-z]*Error: )?(\d{4}):/.exec(reason);
  const aiCode = found ? Number(found[1]) : null;
  let code: ErrorCode = "upstream_error";
  if (reason === "model_timeout") code = "model_timeout";
  else if (reason === "model_bad_output") code = "model_bad_output";
  else if (aiCode === 3036 || /daily free allocation/i.test(reason)) code = "quota";
  else if (aiCode === 8007 || /valid JSON/i.test(reason)) code = "invalid_tool_args";
  return { code, aiCode };
}

/** Одно обращение к модели с таймаутом, без повторов. */
async function askModel(
  env: Env,
  model: string,
  messages: unknown[],
  allowTools: boolean,
  timeoutMs: number,
): Promise<{ message: ModelMessage; usage: unknown }> {
  let timer: number | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("model_timeout")), timeoutMs);
  });
  try {
    const run = env.AI.run(model as typeof MODEL, {
      messages,
      tools: toolDefinitions,
      tool_choice: allowTools ? "auto" : "none",
      // parallel_tool_calls не передаётся (по умолчанию true). С false модель всё равно склеивает аргументы,
      // а когда слушается и вызывает по одному, на calculate_total не остаётся из трёх обращений
      max_completion_tokens: MAX_TOKENS,
      temperature: 0.2,
      ...MODEL_PARAMS[model],
    } as never);
    const output = (await Promise.race([run, timeout])) as { choices?: { message?: ModelMessage }[]; usage?: unknown };
    const message = output.choices?.[0]?.message;
    if (!message) throw new Error("model_bad_response");
    // usage нужен только журналу (0.52); остальные поля ответа по-прежнему отбрасываются
    return { message, usage: output.usage };
  } finally {
    clearTimeout(timer);
  }
}

interface RequestedCall {
  id: string;
  name: string;
  args: ParsedArgs;
}

/** Вызовы из ответа модели: обычные или, если их нет, разобранные из разметки в тексте */
function requestedCalls(message: ModelMessage, step: number): RequestedCall[] {
  const structured = (message.tool_calls ?? []).flatMap((toolCall) => {
    const parsed = parseArguments(toolCall.function.arguments);
    return parsed.map((args, index) => ({
      id: parsed.length > 1 ? `${toolCall.id}_${index + 1}` : toolCall.id,
      name: toolCall.function.name,
      args,
    }));
  });
  if (structured.length > 0) return structured;
  return (parseMarkupCalls(message.content ?? "") ?? []).map(({ name, value }, index) => ({
    id: `markup_${step}_${index + 1}`,
    name,
    args: { value, kind: "markup" as const },
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** id товаров из результата find_products и строк расчёта; выбор карточек — в pickCards */
function collectCandidates(name: string, args: ParsedArgs, outcome: { ok: boolean; result: unknown }, into: string[]) {
  if (!outcome.ok || args.kind === "invalid") return;
  if (name === "find_products" && isRecord(outcome.result) && Array.isArray(outcome.result.products)) {
    for (const product of outcome.result.products) {
      if (isRecord(product) && typeof product.id === "string") into.push(product.id);
    }
  }
  if (name === "calculate_total" && isRecord(args.value) && Array.isArray(args.value.items)) {
    for (const item of args.value.items) {
      if (isRecord(item) && typeof item.product_id === "string") into.push(item.product_id);
    }
  }
}

async function consult(
  env: Env,
  model: string,
  question: string,
  lang: Lang,
  calls: CallLogEntry[],
  argsKinds: ArgsKind[],
  trace: { retry?: "empty" | "markup"; deepened?: true; notFound?: true },
  /** Счётчик обращений к модели и токенов для журнала */
  meter: ModelMeter,
  /** Товары, которые вернула find_products или вошли в расчёт: из них код выбирает карточки под ответом */
  candidates: string[],
  tz: string | undefined,
  currency: Currency | undefined,
  /** Результаты функций этого хода: из них код строит context_note для следующего вопроса */
  turnResults: TurnResult[],
  /** Память страницы: прошлые реплики между system prompt и текущим вопросом */
  history: HistoryMessage[],
): Promise<string> {
  const messages: unknown[] = [
    { role: "system", content: withLanguageRule(buildSystemPrompt(SYSTEM_PROMPT, lang), lang) },
    ...fitHistoryToModel(history),
    { role: "user", content: question },
  ];

  const deadline = Date.now() + CHAIN_TIMEOUT_MS;

  // Углубление поиска добавляет ещё одно обращение, но не время: общий предел 28 с остаётся
  let limit = MAX_MODEL_CALLS;
  /** Поиск уже возвращал 0 товаров: следующий пустой поиск — это уже пустой повтор */
  let emptySeen = false;

  for (let step = 1; step <= limit; step++) {
    const left = deadline - Date.now();
    if (left <= 0) throw new Error("model_timeout");
    // Последнее обращение только для ответа: функции уже вызывать нельзя
    const allowTools = step < limit;
    meter.steps += 1;
    const { message, usage } = await askModel(env, model, messages, allowTools, Math.min(MODEL_TIMEOUT_MS, left));
    addUsage(meter, usage);
    const content = stripChannelMarkup(message.content ?? "");
    const markup = TOOL_MARKUP.test(content);
    const parsed = allowTools ? requestedCalls(message, step) : [];

    if (parsed.length === 0) {
      const answer = content.trim();
      if (answer && !markup) {
        // Поиск был пуст, а модель ответила без повтора: один раз просим перечитать вопрос и свой ответ
        if (emptySeen && !trace.deepened && allowTools) {
          trace.deepened = true;
          limit += 1;
          messages.push({ role: "assistant", content: answer }, { role: "user", content: `${DEEPEN_INSTRUCTION} ${REPLY_LANGUAGE_NOTE[lang]}` });
          continue;
        }
        // После инструкции модель так и не повторила поиск: это тот же пустой повтор, ответ кодом
        if (emptySeen && trace.deepened) {
          trace.notFound = true;
          return NOT_FOUND_ANSWER[lang];
        }
        return answer;
      }
      // Пустой ответ или неразобранная разметка: один повтор в рамках тех же 3 обращений и 28 с
      if (trace.retry || !allowTools) throw new Error("model_bad_output");
      trace.retry = markup ? "markup" : "empty";
      continue;
    }

    // Модели возвращается не её сообщение как есть, а собранное заново:
    // Workers AI отклоняет обращение, если arguments не JSON-строка
    messages.push({
      role: "assistant",
      content: markup ? "" : content,
      tool_calls: parsed.map(({ id, name, args }) => ({
        id,
        type: "function",
        function: {
          name,
          arguments: args.kind === "invalid" ? "{}" : JSON.stringify(args.value),
        },
      })),
    });
    const toolMessages: { id: string; result: unknown; search: boolean; emptySearch: boolean }[] = [];
    for (const { id, name, args } of parsed) {
      const reject = (summary: string, error = summary) => ({
        ok: false,
        summary,
        meta: { error: true as const },
        result: { error },
      });
      let outcome;
      if (calls.length >= MAX_TOOL_CALLS) {
        outcome = reject("слишком много вызовов");
      } else if (args.kind === "invalid") {
        outcome = reject(
          "некорректные аргументы вызова",
          "аргументы не распознаны: повтори вызов с корректными аргументами или ответь без функции",
        );
      } else {
        outcome = await runTool(name, args.value, lang, tz, currency, env);
      }
      calls.push({ name, arguments: args.value, ok: outcome.ok, summary: outcome.summary, meta: outcome.meta });
      argsKinds.push(args.kind);
      collectCandidates(name, args, outcome, candidates);
      turnResults.push({ name, ok: outcome.ok && args.kind !== "invalid", result: outcome.result });
      toolMessages.push({
        id,
        result: outcome.result,
        search: name === "find_products",
        emptySearch: name === "find_products" && outcome.ok && (outcome.meta as { total?: number }).total === 0,
      });
    }

    // Пустой поиск и повтор: повтор один на запрос (его делает модель сама или после инструкции выше).
    // Повтор тоже пуст — честный ответ кодом, без обращения к модели и без обещаний персоналу.
    // Пустым считается шаг, где поиск был и все поиски шага вернули 0 товаров.
    const allEmpty = toolMessages.some((message) => message.search) && toolMessages.every((m) => !m.search || m.emptySearch);
    if (allEmpty && emptySeen) {
      trace.notFound = true;
      return NOT_FOUND_ANSWER[lang];
    }
    if (allEmpty) emptySeen = true;
    else if (toolMessages.some((message) => message.search)) emptySeen = false;
    for (const message of toolMessages) {
      messages.push({ role: "tool", tool_call_id: message.id, content: JSON.stringify(withReplyLanguage(message.result, lang)) });
    }
  }

  throw new Error("model_bad_output");
}

async function handleConsult(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Только POST" }, 405, { Allow: "POST" });
  if (!isOwnSite(request, url)) return json({ error: "Запрос разрешён только с сайта KazMed" }, 403);

  const input = await readInput(request);
  if ("error" in input) return json({ error: input.error }, 400);

  const { question, lang, tz, currency, history } = input;
  // Считаются только запросы, которые дошли бы до модели и тратили бы квоту
  if (!(await withinRateLimit(request, env))) {
    // Короткое событие журнала: текста вопроса нет, только длина
    console.log(JSON.stringify(buildRateLimitedLog({ lang, length: question.length, dataMode: dataMode() })));
    return json({ error: "Слишком много вопросов. Повторите через минуту." }, 429, {
      "Retry-After": String(RATE_PERIOD_SECONDS),
    });
  }

  const model = pickModel(url);
  const started = Date.now();
  const calls: CallLogEntry[] = [];
  const argsKinds: ArgsKind[] = [];
  const trace: { retry?: "empty" | "markup"; deepened?: true; notFound?: true } = {};
  const candidates: string[] = [];
  const turnResults: TurnResult[] = [];
  const meter = newMeter();
  // Текст вопроса в журнал не пишется: только длина, язык, имена функций, вид аргументов, время, исход и токены (0.52: consult-log.ts)
  const log = (status: number, outcome: "ok" | "not_found" | "model_timeout" | "model_error" | "bad_output", extra: Record<string, unknown> = {}) =>
    console.log(
      JSON.stringify(
        buildConsultLog({
          status,
          outcome,
          lang,
          length: question.length,
          ...(history ? { history: history.length } : {}),
          calls: calls.map((call) => ({ name: call.name, ok: call.ok })),
          argsKind: argsKinds,
          ms: Date.now() - started,
          trace,
          meter,
          dataMode: dataMode(),
          extra,
        }),
      ),
    );

  try {
    const answer = await consult(env, model, question, lang, calls, argsKinds, trace, meter, candidates, tz, currency, turnResults, history ?? []);
    log(200, trace.notFound ? "not_found" : "ok");
    // Карточки только если ответ не «не нашлось»: после пустого повтора товаров под ответом нет
    const cards = trace.notFound ? [] : pickCards(candidates, answer);
    // context_note строит код из результатов функций; после «не нашлось» ответ кодом и данных хода нет
    const contextNote = trace.notFound ? undefined : buildContextNote(turnResults);
    return json({ answer, calls, products: cards, model, ms: Date.now() - started, ...(contextNote ? { context_note: contextNote } : {}) });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const { code, aiCode } = classifyError(reason);
    // Ошибка может повторять тело обращения, поэтому вырезается и вопрос в виде JSON-строки
    const safe = reason.replaceAll(question, "[вопрос]").replaceAll(JSON.stringify(question).slice(1, -1), "[вопрос]");
    const errorType = error instanceof Error ? error.name.slice(0, 40) : typeof error;
    log(502, outcomeOfError(reason), { code, aiCode, errorType, error: safe.slice(0, 200) });
    return json(
      {
        error:
          reason === "model_timeout"
            ? "Модель не ответила вовремя. Попробуйте ещё раз."
            : "Консультант сейчас недоступен. Попробуйте позже.",
        code,
      },
      502,
    );
  }
}

/**
 * Курсы для показа цен. Модель не вызывается, нейроны не расходуются. Сбой — 503 и { ok: false }
 * (а не 200): его не кэшируют ни браузер, ни прокси, и он виден в статистике Worker.
 */
async function handleRates(request: Request): Promise<Response> {
  if (request.method !== "GET") return json({ error: "Только GET" }, 405, { Allow: "GET" });
  const rates = await getSiteRates(new Date());
  if (!rates) return json({ ok: false }, 503);
  return json(rates, 200, { "Cache-Control": `public, max-age=${RATES_MAX_AGE_SECONDS}` });
}

/**
 * Контакты персонала для окна консультанта (проход 6.4а). Отдаётся только результат staffContacts(env):
 * значение и признак «образец» по каждому каналу; больше ничего из env не отдаётся. Без кэша: секрет можно сменить.
 * Заданные контакты видны всем посетителям сайта.
 */
function handleContacts(request: Request, env: Env): Response {
  if (request.method !== "GET") return json({ error: "Только GET" }, 405, { Allow: "GET" });
  return json(staffContacts(env));
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/consult") return handleConsult(request, env, url);
    if (url.pathname === "/api/rates") return handleRates(request);
    if (url.pathname === "/api/contacts") return handleContacts(request, env);
    if (url.pathname === "/api/draft/recalc") return handleDraftRecalc(request, url, { isOwnSite });
    if (url.pathname === "/api/request") return handleStaffRequest(request, env, url, { isOwnSite, waitUntil: (promise) => ctx.waitUntil(promise) });
    const photo = await handlePublicPhotos(request, env, url);
    if (photo) return photo;
    const staff = await handleStaff(request, env, url, { isOwnSite });
    if (staff) return staff;
    if (url.pathname.startsWith("/api/")) return json({ error: "Не найдено" }, 404);
    // Всё остальное — статика; для неизвестных адресов отдаётся index.html (SPA)
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
