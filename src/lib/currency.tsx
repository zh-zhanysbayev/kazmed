/**
 * Валюта показа цен: выбор посетителя и курсы. Единственное место на фронтенде.
 * Тенге — основа и значение по умолчанию; в localStorage пишется только явный выбор.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { convert, isCurrency, type Currency, type SiteRates } from "@/data/currency";
import { useI18n } from "@/i18n";
import { formatMoney } from "@/lib/format";

const STORAGE_KEY = "kazmed-currency";
const RATES_TIMEOUT_MS = 8_000;

function readCurrency(): Currency {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (isCurrency(raw)) return raw;
  } catch {
    // localStorage недоступен
  }
  return "KZT";
}

async function loadRates(): Promise<SiteRates | null> {
  try {
    const response = await fetch("/api/rates", { signal: AbortSignal.timeout(RATES_TIMEOUT_MS) });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<SiteRates> | null;
    return typeof data?.date === "string" && typeof data.rates === "object" && data.rates !== null
      ? (data as SiteRates)
      : null;
  } catch {
    return null;
  }
}

interface CurrencyContextValue {
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  /** Цена из тенге в выбранной валюте; пока курса нет, в тенге */
  price: (tenge: number) => string;
  /** Дата курса, по которому пересчитаны цены */
  rateDate: string | null;
  /** Выбрана не тенге, а курс получить не удалось */
  unavailable: boolean;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  const [currency, setCurrencyState] = useState<Currency>(readCurrency);
  /** undefined: ещё не получены; null: недоступны */
  const [rates, setRates] = useState<SiteRates | null | undefined>(undefined);
  const requested = useRef(false);

  const setCurrency = useCallback((next: Currency) => {
    setCurrencyState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // выбор живёт только до перезагрузки
    }
  }, []);

  // Один запрос за визит и только когда понадобился курс
  useEffect(() => {
    if (currency === "KZT" || requested.current) return;
    requested.current = true;
    void loadRates().then(setRates);
  }, [currency]);

  const value = useMemo<CurrencyContextValue>(() => {
    const perUnit = currency === "KZT" ? undefined : rates?.rates[currency];
    const rate = typeof perUnit === "number" && perUnit > 0 ? { rate: perUnit, quant: 1 } : null;
    return {
      currency,
      setCurrency,
      price: (tenge) =>
        currency !== "KZT" && rate
          ? `≈ ${formatMoney(convert(tenge, rate), currency, lang)}`
          : formatMoney(tenge, "KZT", lang),
      rateDate: rate && rates ? rates.date : null,
      unavailable: currency !== "KZT" && rates !== undefined && !rate,
    };
  }, [currency, rates, lang, setCurrency]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be used inside CurrencyProvider");
  return ctx;
}
