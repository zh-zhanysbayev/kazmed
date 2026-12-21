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
 * ВРЕМЕННЫЕ контакты персонала (заглушка): значения назвал автор проекта 2026-12-21, их работа не проверялась.
 * Показываются только в консультанте, всегда с пометкой «заглушка». Заменить настоящими каналами.
 */
export const staffPlaceholderContacts = { email: "sales@kazmed.kz", whatsapp: "+7 777 111 22 33" };

export const contacts: Contact[] = [
  { id: "github", label: "GitHub", url: "https://github.com/zh-zhanysbayev/kazmed" },
  { id: "telegram", label: "Telegram" }, // позже: ссылка на бота
  { id: "whatsapp", label: "WhatsApp" }, // позже: ссылка на контакт
  { id: "email", label: "Email" }, // позже
];
