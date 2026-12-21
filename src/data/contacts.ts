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
 * Заменить настоящими каналами.
 */
export const staffPlaceholderContacts = { email: "example@example.com", whatsapp: "+7 (XXX) XXX-XX-XX" };

export const contacts: Contact[] = [
  { id: "github", label: "GitHub", url: "https://github.com/zh-zhanysbayev/kazmed" },
  { id: "telegram", label: "Telegram" }, // позже: ссылка на бота
  { id: "whatsapp", label: "WhatsApp" }, // позже: ссылка на контакт
  { id: "email", label: "Email" }, // позже
];
