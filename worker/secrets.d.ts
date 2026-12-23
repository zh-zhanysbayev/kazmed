// Секреты Worker (wrangler secret put; локально .dev.vars). Все необязательные: без них показываются образцы.
// worker-configuration.d.ts генерируется wrangler и не правится руками.
interface Env {
  STAFF_EMAIL?: string;
  STAFF_PHONE?: string;
  STAFF_WHATSAPP?: string;
  /** Соль для хеша IP в счётчике частоты запросов к персоналу (проход 6.2); без неё IP хешируется без соли */
  IP_SALT?: string;
  /** Вход персонала через Google (проход 6.3). Без них вход отвечает «не настроен», сайт работает. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Ключ HMAC-SHA256 для подписи кук входа и сессии сотрудника */
  SESSION_SECRET?: string;
  /** Уведомления персоналу о новой заявке (проход 6.4б). Канал включён, только если заданы оба его секрета */
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  RESEND_API_KEY?: string;
  /** Адрес аккаунта Resend (без своего домена письма идут только на него); это не STAFF_EMAIL */
  NOTIFY_EMAIL?: string;
}
