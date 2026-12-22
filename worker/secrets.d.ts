// Секреты Worker (wrangler secret put; локально .dev.vars). Все необязательные: без них показываются образцы.
// worker-configuration.d.ts генерируется wrangler и не правится руками.
interface Env {
  STAFF_EMAIL?: string;
  STAFF_PHONE?: string;
  STAFF_WHATSAPP?: string;
  /** Соль для хеша IP в счётчике частоты запросов к персоналу (проход 6.2); без неё IP хешируется без соли */
  IP_SALT?: string;
}
