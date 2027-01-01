// Подтверждение входа на сайт (0.51): запоминается только на сессию браузера (sessionStorage).
// Читают и пишут окно входа (EntryGate) и страница /left. Любая ошибка хранилища безвредна: окно просто появится снова.

const CONFIRMED_KEY = "kazmed-entry-confirmed";

export function readEntryConfirmed(): boolean {
  try {
    return sessionStorage.getItem(CONFIRMED_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveEntryConfirmed() {
  try {
    sessionStorage.setItem(CONFIRMED_KEY, "1");
  } catch {
    // без sessionStorage окно вернётся после перезагрузки: безвредно
  }
}

export function clearEntryConfirmed() {
  try {
    sessionStorage.removeItem(CONFIRMED_KEY);
  } catch {
    // нечего сбрасывать
  }
}
