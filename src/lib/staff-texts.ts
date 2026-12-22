/**
 * Тексты кабинета персонала (/staff). Кабинет в проходе 6.3 только на русском: это решение автора и сознательное
 * отклонение от «трёх языков сайта». Все тексты собраны здесь, чтобы позже добавить другие языки заменой этого файла словарём.
 */
export const staffText = {
  pageTitle: "Кабинет персонала — KazMed",
  heading: "Кабинет персонала",
  demoNotice: "Демо: уведомления о новых запросах пока не отправляются, обновляйте список вручную.",
  loading: "Загрузка…",

  loginTitle: "Вход для сотрудников",
  loginText: "Войдите через свой аккаунт Google. Доступ есть только у сотрудников из списка.",
  loginButton: "Войти через Google",
  sessionExpired: "Сессия закончилась или доступ отключён. Войдите снова.",

  signedInAs: "Вы вошли как",
  logout: "Выйти",
  logoutFailed: "Не удалось выйти. Попробуйте ещё раз.",

  refresh: "Обновить",
  refreshed: "Список обновлён",
  filterStatus: "Статус",
  filterAll: "Все",
  showTest: "Показывать тестовые",
  listTitle: "Запросы посетителей",
  empty: "Запросов нет.",
  loadFailed: "Не удалось загрузить данные. Попробуйте ещё раз.",
  total: (count: number) => `Всего: ${count}`,
  pageOf: (page: number, pages: number) => `Страница ${page} из ${pages}`,
  pagesNav: "Страницы списка",
  systemActor: "система",
  prevPage: "Назад",
  nextPage: "Вперёд",
  open: "Открыть",
  openRequest: (id: string) => `Открыть запрос ${id}`,

  backToList: "К списку",
  cardTitle: (id: string) => `Запрос ${id}`,
  created: "Создан",
  contact: "Контакт",
  contactMethod: "Способ связи",
  name: "Имя",
  noName: "Имя не указано",
  note: "Примечание посетителя",
  noNote: "Примечания нет",
  context: "Последние вопросы посетителя консультанту",
  noContext: "Вопросов нет",
  source: "Откуда запрос",
  consent: "Согласие",
  language: "Язык и валюта",
  testBadge: "Тестовый",
  items: "Позиции",
  noItems: "Позиций нет",
  itemName: "Товар",
  itemQty: "Количество",
  itemPrice: "Цена, ₸",
  itemSum: "Сумма, ₸",
  itemsCount: (count: number) => `Позиций: ${count}`,
  totalSum: "Итого",
  events: "События",
  noEvents: "Событий нет",

  changeStatus: "Сменить статус",
  statusChanged: "Статус изменён",
  statusFailed: "Не удалось сменить статус",
  statusConflict: "Статус уже изменил другой сотрудник. Данные обновлены.",
  noteLabel: "Заметка сотрудника",
  noteHint: (max: number) => `До ${max} символов`,
  noteCounter: (count: number, max: number) => `${count} из ${max}`,
  noteAdd: "Добавить заметку",
  noteSaved: "Заметка сохранена",
  noteEmpty: "Введите текст заметки",
  noteFailed: "Не удалось сохранить заметку",

  priority: (value: number) => (value === 1 ? "Срочный (телефон, мессенджер)" : "Обычный (почта)"),
  priorityShort: (value: number) => (value === 1 ? "1" : "2"),
  priorityLabel: "Приоритет",
} as const;

export const STATUS_LABEL: Record<string, string> = {
  new: "Новый",
  in_progress: "В работе",
  done: "Выполнен",
  rejected: "Отклонён",
};

export const STATUS_ACTION: Record<string, string> = {
  new: "Вернуть в новые",
  in_progress: "Взять в работу",
  done: "Отметить выполненным",
  rejected: "Отклонить",
};

export const METHOD_LABEL: Record<string, string> = {
  phone: "Телефон",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  email: "Почта",
};

export const SOURCE_LABEL: Record<string, string> = {
  consultant: "Консультант",
  request_list: "Список запроса",
  smoke: "Тестовый",
};

export const EVENT_LABEL: Record<string, string> = {
  created: "Запрос создан",
  notify_stub: "Уведомление (заглушка)",
  status_changed: "Смена статуса",
  note: "Заметка",
};

export const ERROR_TEXT: Record<string, string> = {
  invalid_note: "Заметка должна быть от 1 до 500 символов",
  same_status: "Этот статус уже установлен",
  not_found: "Запрос не найден",
  forbidden_origin: "Запрос отклонён: чужой источник",
  bad_content_type: "Запрос отклонён: неверный формат",
  db_unavailable: "База сейчас недоступна",
};
