/** Проверка, что запрос пришёл со своего сайта (общая для консультанта, формы запроса и кабинета персонала). */

export function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/**
 * Запросы только со своего сайта. Защищает от чужих страниц в браузере;
 * скрипт может подделать заголовки, для него есть лимит частоты.
 */
export function isOwnSite(request: Request, url: URL): boolean {
  const origin = request.headers.get("Origin");
  const local = isLocalHost(url.hostname);
  if (origin !== null) {
    if (origin === url.origin) return true;
    // В локальной разработке разрешён любой порт localhost
    return local && URL.canParse(origin) && isLocalHost(new URL(origin).hostname);
  }
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  if (fetchSite !== null) return fetchSite === "same-origin";
  return local;
}
