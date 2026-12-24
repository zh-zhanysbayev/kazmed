/**
 * Очистка корзины после успешной отправки заявки со страницы корзины (проход 6.5ж, 0.25).
 * Корзину нельзя очищать сразу: пустая корзина размонтирует форму, и окно с номером заявки пропало бы.
 * Поэтому: `markSent` (успех ответа сервера) только запоминает, `flush` очищает корзину один раз —
 * при закрытии окна успеха или при уходе со страницы корзины. Без `markSent` (ошибка, 400, 429/503, сеть,
 * отмена, закрытие окна без отправки) `flush` ничего не делает.
 */
export interface CartClearAfterSuccess {
  markSent: () => void;
  flush: () => boolean;
  readonly pending: boolean;
}

export function createCartClearAfterSuccess(clear: () => void): CartClearAfterSuccess {
  let pending = false;
  return {
    markSent() {
      pending = true;
    },
    flush() {
      if (!pending) return false;
      pending = false;
      try {
        clear();
      } catch {
        // сбой очистки не должен ломать страницу
      }
      return true;
    },
    get pending() {
      return pending;
    },
  };
}
