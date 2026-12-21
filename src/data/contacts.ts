// Контакты проекта. Выдуманных адресов, номеров и ссылок здесь быть не должно:
// пока у канала нет `url`, на странице «О нас» он показывается неактивным с пометкой «скоро».

export type ContactId = "github" | "telegram" | "whatsapp" | "email";

export interface Contact {
  id: ContactId;
  label: string;
  /** Ссылка на канал. Нет ссылки — «пилюля» неактивна («скоро»). */
  url?: string;
  /**
   * Путь к картинке с QR-кодом канала (например, "/qr/telegram.png").
   * Пока QR-кодов нет, поле не заполняется; на сайте QR сейчас не показывается.
   */
  qr?: string;
}

/**
 * ОБРАЗЦЫ контактов персонала, не настоящие: example.com зарезервирован (RFC 2606), номер из «X» не набирается.
 * Показываются только в консультанте, всегда с пометкой «образец, не настоящие контакты», без ссылок mailto: и tel:.
 * Настоящие значения в репозиторий не пишутся: они приходят в Worker из секретов (staffContacts).
 */
export const staffPlaceholderContacts = { email: "example@example.com", whatsapp: "+7 (XXX) XXX-XX-XX" };

/** Переменные с настоящими контактами: секреты Worker, локально .dev.vars */
export interface StaffContactsEnv {
  STAFF_EMAIL?: string;
  STAFF_PHONE?: string;
  STAFF_WHATSAPP?: string;
}

/**
 * Контакты персонала: значение из секрета, а если его нет или оно пустое — образец (sample: true).
 * Отдельного канала «телефон» нет: STAFF_PHONE показывается как WhatsApp, когда не задан STAFF_WHATSAPP.
 */
export function staffContacts(env: StaffContactsEnv = {}) {
  const pick = (real: string | undefined, placeholder: string) => {
    const value = real?.trim();
    return value ? { value, sample: false } : { value: placeholder, sample: true };
  };
  return {
    email: pick(env.STAFF_EMAIL, staffPlaceholderContacts.email),
    whatsapp: pick(env.STAFF_WHATSAPP?.trim() || env.STAFF_PHONE, staffPlaceholderContacts.whatsapp),
  };
}

export const contacts: Contact[] = [
  { id: "github", label: "GitHub", url: "https://github.com/zh-zhanysbayev/kazmed" },
  { id: "telegram", label: "Telegram" }, // позже: ссылка на бота
  { id: "whatsapp", label: "WhatsApp" }, // позже: ссылка на контакт
  { id: "email", label: "Email" }, // позже
];
