# KazMed

Учебный проект (ДЗ 14): сайт продажи медицинских товаров и оборудования для Казахстана — от шприцов и тонометров до КТ/МРТ.

Версия 0.3 (бета): shadcn/ui + Tailwind CSS, светлая и тёмная тема, боковая панель настроек, цветовые схемы. Состав сайта: главная, каталог (фильтр по категории и поиск), карточка товара и корзина (хранится в localStorage). Товары и цены — **демо-данные** (`src/data/products.ts`), фото пока нет — показывается блок «Фото готовится».

Живой сайт: https://kazmed.zh-zhanysbayev.workers.dev/

## Стек

React + Vite + TypeScript + `@cloudflare/vite-plugin` + `react-router`. Оформление: shadcn/ui + Tailwind CSS 4, иконки lucide-react, шрифт Inter; боковая панель написана вручную на базе компонента Sheet. Один файл стилей: `src/index.css`.

## Запуск локально

Нужен Node.js.

```powershell
npm install
npm run dev
```

Сайт откроется на http://localhost:5173.

Проверка сборки:

```powershell
npm run build
```

## Деплой

Деплой автоматический: GitHub → Cloudflare подключается вручную в интерфейсе Cloudflare.

- Деплой делается только так: `commit` + `push` в ветку `main`.
- Вручную не деплоить (`wrangler deploy` и `wrangler login` не использовать).
- «Edit code» в веб-интерфейсе Cloudflare не использовать — правки вносятся только в репозитории.
- Секреты (токены, ключи) в репозиторий не добавлять; `.env` и `.dev.vars` игнорируются git.

## Подтверждение автодеплоя

Список Deployments проекта `kazmed` в Cloudflare: последняя сборка из ветки `main` в статусе Ready.

![Cloudflare, kazmed, Deployments: сборка из main, статус Ready](docs/img/cloudflare-deployments-main-ready.jpg)


## Выбор дизайн-системы

Для версии 0.2 (бета) выбрана связка shadcn/ui + Tailwind CSS. Сравнивались shadcn/ui, Material UI и React-Bootstrap.
Решающий довод: сайту нужен собственный узнаваемый вид, а компоненты shadcn/ui лежат в коде проекта и правятся как обычные файлы.
Тёмная тема: CSS-переменные и класс `.dark`, переключатель в шапке.
Мобильная версия: брейкпоинты Tailwind, меню и фильтры в панели `Sheet`.
Шрифт: Inter (кириллица и казахские буквы), подключён пакетом `@fontsource-variable/inter`.
В проекте одна дизайн-система: Material UI и Bootstrap не используются, обычный CSS версии 0.1 удалён.
Версии Tailwind и плагина Vite закреплены точными номерами.
Полная запись обсуждения: [docs/design-system-discussion.md](docs/design-system-discussion.md).
Решение и аргументы: [docs/design-system-decision.md](docs/design-system-decision.md).

## Дизайн 0.3 (бета)

Второй проход по дизайну на той же системе (shadcn/ui + Tailwind): версия 0.2 выглядела плоско, цвета были тусклые, настройки спрятаны в меню.
- Палитра: глубокий сине-фиолетовый navy в тёмной теме, холодный голубоватый фон и заметные тени в светлой; пять акцентов категорий (violet, orange, pink, blue, emerald) с цветными чипами; связь «категория → акцент» лежит в `src/lib/category-style.ts`.
- Глубина: hero с радиальными градиентами и собственной SVG-иллюстрацией, плитки с числами из данных каталога, карточки с рамкой, тенью и свечением акцента при наведении; анимации отключаются при `prefers-reduced-motion`.
- Боковая панель: узкая полоса с иконками от 1024 px, выезжает по кнопке, закрепляется (`aria-pressed`); на узких экранах открывается как Sheet. В ней тема и четыре цветовые схемы («Клиника», «Океан», «Сирень», «Закат»); схема меняет только основной цвет (атрибут `data-palette` на `<html>`).
- В `localStorage` хранятся `kazmed-theme`, `kazmed-palette`, `kazmed-sidebar-pinned`; инлайн-скрипт в `index.html` применяет их до отрисовки.

![Светлая тема, 1280 px](docs/img/design-0.3-light.png)
![Тёмная тема, 1280 px](docs/img/design-0.3-dark.png)
![Тёмная тема, 375 px, открытая панель](docs/img/design-0.3-mobile.png)

## Об авторах коммитов

Имя автора коммитов `phase:two` взято из имени профиля пользователя в Claude, а `zh-zhanysbayev` — логин на GitHub.
Поэтому в Cloudflare Deployments виден автор «phase:two», а на GitHub коммиты привязаны к аккаунту `zh-zhanysbayev` через noreply-почту.
Это один и тот же человек.
Строку `Co-Authored-By: Claude …` в сообщениях коммитов добавляет Claude Code; она оставлена как есть.
