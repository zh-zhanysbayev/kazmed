/**
 * POST /api/draft/recalc (проход 6.5б): пересчёт черновика заявки, сохранённого в браузере, по текущим ценам и правилам.
 * Расчёт делает тот же код, что prepare_request и calculate_total (recalcDraft и composeDraft в worker/tools.ts).
 * Модель не вызывается, в базу ничего не пишется, ответ не кэшируется. Личных данных в запросе нет: только id, количества и зона.
 */
import { recalcDraft } from "./tools";

const MAX_BODY_CHARS = 4_096;

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export async function handleDraftRecalc(
  request: Request,
  url: URL,
  deps: { isOwnSite: (request: Request, url: URL) => boolean },
): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "Только POST" }, 405, { Allow: "POST" });
  if (!deps.isOwnSite(request, url)) return json({ ok: false, error: "Запрос разрешён только с сайта KazMed" }, 403);

  const declared = Number(request.headers.get("Content-Length") ?? 0);
  if (declared > MAX_BODY_CHARS) return json({ ok: false, error: "Слишком большое тело запроса" }, 413);
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) return json({ ok: false, error: "Слишком большое тело запроса" }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: "Тело запроса должно быть JSON" }, 400);
  }

  const outcome = recalcDraft(body);
  // Код варианта (unknown_variant, variant_required): тело { ok, error: код, field }, как у ответов формы заявки
  if (!outcome.ok) return json(outcome.code ? { ok: false, error: outcome.code, field: "items" } : { ok: false, error: outcome.error }, 400);
  return json({ ok: true, ...outcome.body });
}
