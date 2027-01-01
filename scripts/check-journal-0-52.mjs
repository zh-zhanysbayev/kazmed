// Проверки 0.52: журнал консультанта «исход и стоимость». Без сети и платного ИИ: env.AI подставной.
//   node scripts/check-journal-0-52.mjs [корень проекта]
import { check, finish, load, read } from "./check-lib.mjs";

const { buildConsultLog, buildRateLimitedLog, newMeter, addUsage, outcomeOfError } = await load("worker/consult-log.ts");
const { dataMode } = await load("src/data/access.ts");
const { CONSENT_VERSION } = await load("src/lib/request-rules.ts");

// ---------- а) сценарии buildConsultLog ----------
const Q = "УНИКАЛЬНАЯ-СТРОКА-ВОПРОСА-7f3a91";
const A = "УНИКАЛЬНЫЙ-ОТВЕТ-55b2";
const base = { lang: "ru", length: 40, argsKind: [], ms: 120, trace: {}, dataMode: "demo_visible" };
const meterOf = (steps, ...usages) => {
  const m = newMeter();
  m.steps = steps;
  for (const u of usages) addUsage(m, u);
  return m;
};
const u = (i, o) => ({ prompt_tokens: i, completion_tokens: o, total_tokens: i + o });

const sCalc = buildConsultLog({ ...base, status: 200, outcome: "ok", history: 2, calls: [{ name: "find_products", ok: true }, { name: "calculate_total", ok: true }], argsKind: ["object", "object"], meter: meterOf(3, u(100, 10), u(150, 20), u(200, 30)) });
check("ответ с расчётом: outcome ok, steps 3, searched 1, calc true, request false, tools_failed 0", sCalc.outcome === "ok" && sCalc.steps === 3 && sCalc.searched === 1 && sCalc.calc === true && sCalc.request === false && sCalc.tools_failed === 0);
check("ответ с расчётом: токены суммируются по трём обращениям (450 / 60), usage не n/a", sCalc.tokens_in === 450 && sCalc.tokens_out === 60 && !("usage" in sCalc));
check("ответ с расчётом: data_mode demo_visible, history 2", sCalc.data_mode === "demo_visible" && sCalc.history === 2);

const sPlain = buildConsultLog({ ...base, status: 200, outcome: "ok", calls: [], meter: meterOf(1, u(80, 8)) });
check("ответ без функций: steps 1, searched 0, calc false, request false, tools_failed 0", sPlain.steps === 1 && sPlain.searched === 0 && sPlain.calc === false && sPlain.request === false && sPlain.tools_failed === 0 && !("history" in sPlain));

const sReq = buildConsultLog({ ...base, status: 200, outcome: "ok", calls: [{ name: "find_products", ok: true }, { name: "find_products", ok: false }, { name: "prepare_request", ok: true }, { name: "calculate_total", ok: false }], meter: meterOf(3, u(1, 1), u(1, 1), u(1, 1)) });
check("поиск ×2, заявка ok, расчёт с ошибкой: searched 2, request true, calc false, tools_failed 2", sReq.searched === 2 && sReq.request === true && sReq.calc === false && sReq.tools_failed === 2);

const sNf = buildConsultLog({ ...base, status: 200, outcome: "not_found", trace: { notFound: true }, calls: [{ name: "find_products", ok: true }, { name: "find_products", ok: true }], meter: meterOf(2, u(100, 5), u(120, 5)) });
check("пустой поиск и not_found: outcome not_found, searched 2, notFound сохранён из trace", sNf.outcome === "not_found" && sNf.searched === 2 && sNf.notFound === true && sNf.calc === false);

const sTimeout = buildConsultLog({ ...base, status: 502, outcome: outcomeOfError("model_timeout"), extra: { code: "model_timeout", aiCode: null, errorType: "Error", error: "model_timeout" }, calls: [], meter: meterOf(1) });
check("таймаут: outcome model_timeout, status 502, steps 1, usage n/a, code сохранён", sTimeout.outcome === "model_timeout" && sTimeout.status === 502 && sTimeout.steps === 1 && sTimeout.usage === "n/a" && sTimeout.code === "model_timeout");
const sErr = buildConsultLog({ ...base, status: 502, outcome: outcomeOfError("8007: function.arguments must be valid JSON"), extra: { code: "invalid_tool_args", aiCode: 8007 }, calls: [{ name: "find_products", ok: true }], meter: meterOf(2, u(100, 5)) });
check("ошибка модели: outcome model_error, aiCode сохранён, токены первого обращения есть", sErr.outcome === "model_error" && sErr.aiCode === 8007 && sErr.tokens_in === 100 && sErr.steps === 2);
check("ошибка без текста кода, квота и прочее: model_error", ["3036: daily free allocation", "upstream", "model_bad_response"].every((r) => outcomeOfError(r) === "model_error"));
const sBad = buildConsultLog({ ...base, status: 502, outcome: outcomeOfError("model_bad_output"), trace: { retry: "empty" }, calls: [], meter: meterOf(2, u(60, 0), u(60, 0)) });
check("неверный вывод: outcome bad_output, retry сохранён, steps 2", sBad.outcome === "bad_output" && sBad.retry === "empty" && sBad.steps === 2);
const s429 = buildRateLimitedLog({ lang: "kk", length: 25, dataMode: "real_only" });
check("429: короткое событие outcome rate_limited, status 429, без calls и токенов, data_mode real_only", s429.outcome === "rate_limited" && s429.status === 429 && s429.event === "consult" && s429.data_mode === "real_only" && !("calls" in s429) && !("steps" in s429) && Object.keys(s429).length === 6);

// ---------- б) usage ----------
const mSum = meterOf(3, u(100, 10), u(200, 20), u(300, 30));
check("сумма usage по трём обращениям: 600 / 60", mSum.tokensIn === 600 && mSum.tokensOut === 60 && mSum.usageSeen === 3);
const sNone = buildConsultLog({ ...base, status: 200, outcome: "ok", calls: [], meter: meterOf(2, undefined, undefined) });
check("usage нет ни в одном ответе: usage «n/a», полей tokens_in и tokens_out нет, нулей нет", sNone.usage === "n/a" && !("tokens_in" in sNone) && !("tokens_out" in sNone));
const sOdd = buildConsultLog({ ...base, status: 200, outcome: "ok", calls: [], meter: meterOf(3, u(10, 1), null, { prompt_tokens: "x" }) });
check("usage неверного вида не считается и не даёт нулей: только 10 / 1 и usage «partial»", sOdd.tokens_in === 10 && sOdd.tokens_out === 1 && sOdd.usage === "partial");
const sFull = buildConsultLog({ ...base, status: 200, outcome: "ok", calls: [], meter: meterOf(1, u(5, 2)) });
check("usage во всех ответах: поля «usage» нет", !("usage" in sFull));
const sNoSteps = buildConsultLog({ ...base, status: 502, outcome: "model_error", calls: [], meter: newMeter() });
check("пустой накопитель: steps 0, usage n/a", sNoSteps.steps === 0 && sNoSteps.usage === "n/a");
check("neurons_est не выдумывается: в событии нет поля neurons_est", ![sCalc, sNone, sErr, sTimeout].some((e) => "neurons_est" in e));

// ---------- в) в событии нет чужого ----------
const secret = buildConsultLog({
  ...base, status: 200, outcome: "ok",
  calls: [{ name: "find_products", ok: true, arguments: { query: Q }, summary: Q, result: A, meta: { q: Q } }],
  meter: meterOf(1, u(1, 1)),
  history: 3,
});
const secretText = JSON.stringify(secret);
check("в событии нет строки вопроса, ответа, аргументов и резюме вызова", !secretText.includes(Q) && !secretText.includes(A));
check("в событии нет ключей question, answer, arguments, summary, ip, history-массива", !/"(question|answer|arguments|summary|ip|contact|phone|email|note)"/.test(secretText) && typeof secret.history === "number");
check("calls в событии: только имена функций (строки)", secret.calls.every((n) => typeof n === "string"));
check("consult-log.ts не читает env и не делает сетевых вызовов", !/\benv\b|fetch\(|AI\.run|showDemo|SHOW_DEMO/.test(read("worker/consult-log.ts").replace(/\/\/.*$/gm, "")));

// ---------- г) режим данных только через dataMode ----------
const idx = read("worker/index.ts");
check("worker/index.ts не читает showDemo и SHOW_DEMO", !/\bshowDemo\b|\bSHOW_DEMO\b/.test(idx));
check("worker/index.ts берёт режим у dataMode() из access.ts", /import \{ dataMode \} from "\.\.\/src\/data\/access"/.test(idx) && /dataMode: dataMode\(\)/.test(idx));
check("dataMode(): при SHOW_DEMO = true «demo_visible»", dataMode() === "demo_visible");
check("в access.ts dataMode() читает showDemo() и ничего больше не менялось (проверка хеша в 0-51)", /export function dataMode\(\)[^}]*showDemo\(\) \? "demo_visible" : "real_only"/.test(read("src/data/access.ts")));
check("слов о демо нет в SYSTEM_PROMPT и описаниях инструментов (проверяет door-0-50)", !/демо/i.test(idx.split("const SYSTEM_PROMPT")[1]?.split("].join")[0] ?? ""));
check("журнал печатается во всех прежних ветках: 200 и 502 через buildConsultLog, 429 через buildRateLimitedLog", (idx.match(/log\((200|502),/g) ?? []).length === 2 && /buildRateLimitedLog/.test(idx) && !/event: "consult"/.test(idx));

// ---------- д) цепочка с подставным env.AI ----------
const worker = (await load("worker/index.ts")).default;
const lines = [];
const origLog = console.log;
console.log = (...a) => lines.push(a.join(" "));
let ipCounter = 0;
async function ask(question, steps, { lang = "ru", ip } = {}) {
  let i = 0;
  const env = { AI: { run: async () => { const s = steps[Math.min(i++, steps.length - 1)]; if (s instanceof Error) throw s; return s; } } };
  lines.length = 0;
  const req = new Request("https://kazmed.test/api/consult", { method: "POST", headers: { Origin: "https://kazmed.test", "Content-Type": "application/json", "CF-Connecting-IP": ip ?? `10.52.0.${++ipCounter}` }, body: JSON.stringify({ question, lang }) });
  const res = await worker.fetch(req, env, { waitUntil() {} });
  const body = await res.json();
  const events = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((e) => e?.event === "consult");
  return { res, body, event: events[0], raw: lines.join("\n"), calls: i };
}
const toolStep = (name, args, usage) => ({ choices: [{ message: { content: "", tool_calls: [{ id: `c_${name}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] } }], ...(usage ? { usage } : {}) });
const textStep = (text, usage) => ({ choices: [{ message: { content: text } }], ...(usage ? { usage } : {}) });

const withUsage = await ask(Q, [toolStep("find_products", { query: "тонометр" }, u(1000, 50)), toolStep("calculate_total", { items: [{ product_id: "tonometer-auto", quantity: 1 }] }, u(1200, 40)), textStep(A, u(1500, 120))]);
check("env.AI с usage: ответ 200, модель вызвана 3 раза", withUsage.res.status === 200 && withUsage.body.answer === A && withUsage.calls === 3, JSON.stringify(withUsage.body).slice(0, 200));
check("env.AI с usage: outcome ok, steps 3, tokens_in 3700, tokens_out 210", withUsage.event?.outcome === "ok" && withUsage.event.steps === 3 && withUsage.event.tokens_in === 3700 && withUsage.event.tokens_out === 210 && !("usage" in withUsage.event), JSON.stringify(withUsage.event));
check("env.AI с usage: searched 1, calc true, request false, tools_failed 0, data_mode demo_visible", withUsage.event?.searched === 1 && withUsage.event.calc === true && withUsage.event.request === false && withUsage.event.tools_failed === 0 && withUsage.event.data_mode === "demo_visible", JSON.stringify(withUsage.event));
check("env.AI с usage: прежние поля события на месте", withUsage.event?.event === "consult" && withUsage.event.status === 200 && withUsage.event.lang === "ru" && withUsage.event.length === Q.length && JSON.stringify(withUsage.event.calls) === '["find_products","calculate_total"]' && withUsage.event.argsKind?.length === 2 && typeof withUsage.event.ms === "number");
check("env.AI с usage: в журнале нет вопроса, ответа и названий товаров из результатов", !withUsage.raw.includes(Q) && !withUsage.raw.includes(A) && !/тонометр/i.test(withUsage.raw.replace(/"find_products"/g, "")), withUsage.raw.slice(0, 300));
check("env.AI с usage: ответ клиенту прежний по составу (answer, calls, products, model, ms)", ["answer", "calls", "products", "model", "ms"].every((k) => k in withUsage.body));

const noUsage = await ask(Q, [toolStep("find_products", { query: "тонометр" }), textStep(A)]);
check("env.AI без usage: цепочка проходит, 200, ответ тот же", noUsage.res.status === 200 && noUsage.body.answer === A);
check("env.AI без usage: usage «n/a», токенов и нулей нет, steps 2", noUsage.event?.usage === "n/a" && !("tokens_in" in noUsage.event) && !("tokens_out" in noUsage.event) && noUsage.event.steps === 2, JSON.stringify(noUsage.event));

const nf = await ask(Q, [toolStep("find_products", { query: "zzzqqqxxx" }, u(10, 1)), toolStep("find_products", { query: "zzzqqqxxx2" }, u(10, 1))]);
check("пустой поиск дважды: ответ кодом, outcome not_found, steps 2, searched 2", nf.res.status === 200 && nf.event?.outcome === "not_found" && nf.event.steps === 2 && nf.event.searched === 2 && nf.event.notFound === true, JSON.stringify(nf.event));

const tmo = await ask(Q, [new Error("model_timeout")]);
check("таймаут: 502, outcome model_timeout, steps 1, usage n/a, code model_timeout", tmo.res.status === 502 && tmo.event?.outcome === "model_timeout" && tmo.event.steps === 1 && tmo.event.usage === "n/a" && tmo.event.code === "model_timeout", JSON.stringify(tmo.event));
const err = await ask(Q, [new Error(`8007: {"message":"function.arguments must be valid JSON","q":"${Q}"}`)]);
check("ошибка модели: 502, outcome model_error, aiCode 8007; вопрос в тексте ошибки вырезан", err.res.status === 502 && err.event?.outcome === "model_error" && err.event.aiCode === 8007 && !err.raw.includes(Q) && err.raw.includes("[вопрос]"), JSON.stringify(err.event));
const bad = await ask(Q, [textStep("", u(10, 0)), textStep("", u(10, 0))]);
check("пустой вывод дважды: 502, outcome bad_output, steps 2, токены 20 / 0", bad.res.status === 502 && bad.event?.outcome === "bad_output" && bad.event.steps === 2 && bad.event.tokens_in === 20 && bad.event.tokens_out === 0, JSON.stringify(bad.event));

// 429: шесть вопросов с одного адреса проходят, седьмой получает 429 и короткое событие
const sameIp = "10.52.9.9";
let last;
for (let i = 0; i < 7; i++) last = await ask(Q, [textStep(A)], { ip: sameIp });
check("седьмой вопрос с одного адреса: 429 и событие rate_limited без текста вопроса и IP", last.res.status === 429 && last.event?.outcome === "rate_limited" && last.event.status === 429 && !last.raw.includes(Q) && !last.raw.includes(sameIp), JSON.stringify(last.event));
console.log = origLog;

// ---------- е) прежние поля ----------
check("в buildConsultLog сохранены event, status, lang, length, calls, argsKind, ms", ["event", "status", "lang", "length", "calls", "argsKind", "ms"].every((k) => k in sCalc));
check("порядок прежних полей не изменился (event, status, lang, length, history, calls, argsKind, ms)", Object.keys(sCalc).slice(0, 8).join() === "event,status,lang,length,history,calls,argsKind,ms", Object.keys(sCalc).join());

// ---------- согласие ----------
check("CONSENT_VERSION = consent-v1", CONSENT_VERSION === "consent-v1");
check("сервер сравнивает согласие с той же константой (worker/request.ts), клиент шлёт её же", /consentVersion !== CONSENT_VERSION/.test(read("worker/request.ts")) && /consentVersion: CONSENT_VERSION/.test(read("src/components/StaffRequestForm.tsx")));
check("старого значения consent-v0-demo нет в коде воркера и сайта", !/consent-v0-demo/.test(read("worker/request.ts") + read("src/lib/request-rules.ts") + read("src/components/StaffRequestForm.tsx")));
check("README: версия 0.52 и consent-v1", /Версия 0\.52 \(бета\)/.test(read("README.md")) && /consent-v1/.test(read("README.md")));
for (const lang of ["ru", "kk", "en"]) check(`${lang}: версия 0.52 в подвале`, /0\.52 \(/.test(read(`src/i18n/${lang}.ts`).match(/"footer.version": "[^"]*"/)?.[0] ?? ""));

finish("check-journal-0-52");
