import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { en } from "./en";
import { kk } from "./kk";
import { LANG_STORAGE_KEY, localize, readLang, type Lang, type Localized, type PluralForms } from "./lang";
import { ru, type Dictionary, type MessageKey } from "./ru";

export { LANGS, type Lang } from "./lang";
export type { MessageKey } from "./ru";

const dictionaries: Record<Lang, Dictionary> = { ru, kk, en };

export type Params = Record<string, string | number>;

/** Текст по ключу: запасной язык ru, подстановки `{name}`, формы числа по `{count}`. */
function translate(lang: Lang, key: MessageKey, params?: Params): string {
  const message: string | PluralForms = dictionaries[lang][key] || ru[key];
  const text =
    typeof message === "string"
      ? message
      : (message[new Intl.PluralRules(lang).select(Number(params?.count ?? 0)) as keyof PluralForms] ??
        message.other);
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    params && name in params ? String(params[name]) : match,
  );
}

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, params?: Params) => string;
  /** Многоязычное поле из данных каталога на текущем языке */
  l: (value: Localized) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang);

  // Сохраняется только явный выбор; автоопределённый язык в localStorage не пишется
  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // выбор живёт только до перезагрузки
    }
  }, []);

  useLayoutEffect(() => {
    document.documentElement.lang = lang;
    document.title = translate(lang, "meta.title");
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", translate(lang, "meta.description"));
  }, [lang]);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t: (key, params) => translate(lang, key, params),
      l: (field) => localize(field, lang),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
