/**
 * Страница кабинета /staff (проход 6.3). Страница одна из SPA: отдаёт её статика, но Worker добавляет запрет индексации
 * на сервере (заголовок X-Robots-Tag и meta robots в самом HTML), чтобы он был виден без запуска скриптов.
 * Данных сотрудников страница не содержит: они приходят из /api/staff/* только при наличии сессии.
 */
export async function serveStaffPage(request: Request, env: Env): Promise<Response> {
  const response = await env.ASSETS.fetch(request);
  const type = response.headers.get("Content-Type") ?? "";
  if (response.status !== 200 || !type.includes("text/html")) return response;
  const html = (await response.text()).replace("</head>", '<meta name="robots" content="noindex"></head>');
  return new Response(request.method === "HEAD" ? null : html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
