/**
 * Уведомления персоналу о новой заявке (проход 6.4б): Telegram-бот и почта через Resend.
 * Два независимых канала. Канал включён, только если заданы ОБА его секрета (TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID;
 * RESEND_API_KEY + NOTIFY_EMAIL); иначе он молча пропускается.
 * Текст уведомления: «Новая заявка», номер и ссылка на /staff. Имя, контакт, примечание и позиции не отправляются.
 * Без повторов; у каждого запроса тайм-аут. Сбой не меняет ответ посетителю и не бросает исключение.
 * В журнал Worker идут только канал, успех и код ошибки: URL Telegram содержит токен, поэтому тексты ошибок fetch не пишутся.
 */

export const NOTIFY_TIMEOUT_MS = 5000;
/** Без своего домена Resend отправляет только на адрес аккаунта и только с этого отправителя */
const RESEND_FROM = "KazMed <onboarding@resend.dev>";

export type NotifyChannel = "telegram" | "email";

export interface NotifyResult {
  channel: NotifyChannel;
  ok: boolean;
  /** «ok» или короткий код: «http 403», «timeout», «network» */
  detail: string;
}

export interface NotifyDeps {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

function has(value: string | undefined): value is string {
  return typeof value === "string" && value.trim() !== "";
}

export function enabledChannels(env: Env): NotifyChannel[] {
  const channels: NotifyChannel[] = [];
  if (has(env.TELEGRAM_BOT_TOKEN) && has(env.TELEGRAM_CHAT_ID)) channels.push("telegram");
  if (has(env.RESEND_API_KEY) && has(env.NOTIFY_EMAIL)) channels.push("email");
  return channels;
}

/** Текст уведомления: ничего о посетителе */
export function notificationText(publicId: string, origin: string): string {
  return `Новая заявка ${publicId}\n${origin}/staff`;
}

async function post(
  doFetch: typeof fetch,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await doFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    // Тело ответа не читается и не логируется
    return response.ok ? "ok" : `http ${response.status}`;
  } catch (error) {
    return controller.signal.aborted || (error instanceof Error && error.name === "AbortError") ? "timeout" : "network";
  } finally {
    clearTimeout(timer);
  }
}

/** Отправляет уведомления по включённым каналам. Не бросает исключений */
export async function sendNotifications(
  env: Env,
  publicId: string,
  origin: string,
  deps: NotifyDeps = {},
): Promise<NotifyResult[]> {
  const doFetch = deps.fetch ?? fetch;
  const timeoutMs = deps.timeoutMs ?? NOTIFY_TIMEOUT_MS;
  const text = notificationText(publicId, origin);
  const jobs = enabledChannels(env).map(async (channel): Promise<NotifyResult> => {
    try {
      const detail =
        channel === "telegram"
          ? await post(
              doFetch,
              `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN!.trim()}/sendMessage`,
              {},
              { chat_id: env.TELEGRAM_CHAT_ID!.trim(), text, disable_web_page_preview: true },
              timeoutMs,
            )
          : await post(
              doFetch,
              "https://api.resend.com/emails",
              { Authorization: `Bearer ${env.RESEND_API_KEY!.trim()}` },
              { from: RESEND_FROM, to: [env.NOTIFY_EMAIL!.trim()], subject: `Новая заявка ${publicId}`, text },
              timeoutMs,
            );
      return { channel, ok: detail === "ok", detail };
    } catch {
      return { channel, ok: false, detail: "network" };
    }
  });
  return Promise.all(jobs);
}

/** Строка для журнала событий заявки: «telegram: ok; email: http 403» */
export function summarize(results: NotifyResult[]): string {
  return results.map((result) => `${result.channel}: ${result.detail}`).join("; ");
}

/**
 * Отправка после записи заявки (вызывается через ctx.waitUntil): рассылка, итог в request_events и журнал Worker.
 * Тип события — notify_stub: CHECK схемы (миграция 0001) других типов для этого не допускает, новых миграций нет.
 */
export async function notifyNewRequest(
  env: Env,
  publicId: string,
  origin: string,
  deps: NotifyDeps = {},
): Promise<void> {
  try {
    if (enabledChannels(env).length === 0) return;
    const results = await sendNotifications(env, publicId, origin, deps);
    for (const result of results) {
      console.log(JSON.stringify({ event: "staff_notify", channel: result.channel, ok: result.ok, code: result.detail }));
    }
    if (env.CLOUDFLARE_DB) {
      await env.CLOUDFLARE_DB.prepare(
        `INSERT INTO request_events (request_id, at, actor, type, note)
         SELECT id, ?2, 'system', 'notify_stub', ?3 FROM requests WHERE public_id = ?1`,
      )
        .bind(publicId, new Date().toISOString(), summarize(results))
        .run();
    }
  } catch {
    console.log(JSON.stringify({ event: "staff_notify", ok: false, code: "internal" }));
  }
}
