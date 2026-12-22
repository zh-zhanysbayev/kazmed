/**
 * Правила запроса к персоналу, общие для формы (подсказки сразу) и Worker (окончательная проверка).
 * Решает всегда сервер: проверка в форме только удобство.
 */
export const CONSENT_VERSION = "consent-v0-demo";
export const MAX_ITEMS = 30;
export const MAX_QTY = 10_000;
export const MAX_NOTE = 500;
export const MAX_NAME = 80;
export const MAX_CONTACT = 120;
export const MAX_CONTEXT_QUESTIONS = 3;
export const MAX_CONTEXT_LENGTH = 300;

export const CONTACT_METHODS = ["phone", "whatsapp", "telegram", "email"] as const;
export type ContactMethod = (typeof CONTACT_METHODS)[number];
export const REQUEST_SOURCES = ["consultant", "request_list", "smoke"] as const;
export type RequestSource = (typeof REQUEST_SOURCES)[number];

/** Телефон: цифры, пробелы, скобки, дефисы, точки; 10–15 цифр; хранится как «+цифры» */
export function normalizePhone(value: string): string | null {
  const text = value.trim();
  if (!/^\+?[\d\s().-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
}

/** Telegram: «@имя» (5–32 символа: латиница, цифры, подчёркивание) или телефон */
export function normalizeTelegram(value: string): string | null {
  const text = value.trim();
  if (/^@[A-Za-z0-9_]{5,32}$/.test(text)) return text;
  return normalizePhone(text);
}

export function normalizeEmail(value: string): string | null {
  const text = value.trim();
  if (text.length > MAX_CONTACT) return null;
  return /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/.test(text) ? text : null;
}

export function normalizeContact(method: ContactMethod, value: string): string | null {
  if (method === "email") return normalizeEmail(value);
  if (method === "telegram") return normalizeTelegram(value);
  return normalizePhone(value);
}
