// Побочный модуль: разрешает импорты без расширения (`./products-new`) как `.ts`. Подключается первым импортом в скриптах проверки.
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[a-z]+$/i.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        // нет такого .ts: пробуем как есть
      }
    }
    return nextResolve(specifier, context);
  },
});
