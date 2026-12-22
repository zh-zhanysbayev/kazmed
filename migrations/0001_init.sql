-- KazMed, проход 6.2: база запросов к персоналу (Cloudflare D1, база kazmed-db).
-- Деньги только целые тенге. Товары в базе не хранятся: каталог живёт в коде (src/data/products.ts).

CREATE TABLE requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Случайный номер запроса (8 символов): его видит посетитель. Последовательный id наружу не отдаётся.
  public_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'done', 'rejected')),
  contact_method TEXT NOT NULL CHECK (contact_method IN ('phone', 'whatsapp', 'telegram', 'email')),
  contact_value TEXT NOT NULL,
  name TEXT,
  lang TEXT NOT NULL,
  currency TEXT NOT NULL,
  note TEXT CHECK (note IS NULL OR length(note) <= 500),
  -- До трёх последних вопросов посетителя консультанту (JSON-массив строк). Ответы модели не хранятся.
  context TEXT,
  consent_at TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  -- Ставит код: телефон, WhatsApp, Telegram = 1; почта = 2
  priority INTEGER NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('consultant', 'request_list', 'smoke'))
);

CREATE TABLE request_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  name_snapshot TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty BETWEEN 1 AND 10000),
  -- Снимок цены из каталога на сервере (целые тенге); цена из тела запроса не берётся
  unit_price_kzt INTEGER NOT NULL
);

CREATE TABLE request_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  -- 'system' или почта сотрудника (с прохода 6.3)
  actor TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('created', 'notify_stub', 'status_changed', 'note')),
  note TEXT
);

-- Заполняется в проходе 6.3; в 6.2 только создаётся
CREATE TABLE staff (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

-- Счётчик частоты: хеш IP (SHA-256 с солью) и время; сам IP не хранится
CREATE TABLE rate_events (
  ip_hash TEXT NOT NULL,
  at TEXT NOT NULL
);

CREATE INDEX idx_requests_queue ON requests (status, priority, created_at);
CREATE INDEX idx_request_items_request ON request_items (request_id);
CREATE INDEX idx_request_events_request ON request_events (request_id);
CREATE INDEX idx_rate_events_ip_at ON rate_events (ip_hash, at);
