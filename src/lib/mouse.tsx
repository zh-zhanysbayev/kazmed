import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * Настройки мыши. Хранятся как "on" / "off":
 * kazmed-cursor (по умолчанию on) и kazmed-hover-invert (по умолчанию off).
 * Применяются атрибутами data-cursor и data-hover-invert на <html>;
 * инлайн-скрипт в index.html ставит их до отрисовки.
 */
const CURSOR_KEY = "kazmed-cursor";
const INVERT_KEY = "kazmed-hover-invert";

function read(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === "on") return true;
    if (raw === "off") return false;
  } catch {
    // localStorage недоступен
  }
  return fallback;
}

function write(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? "on" : "off");
  } catch {
    // выбор живёт только до перезагрузки
  }
}

interface MouseContextValue {
  coloredCursor: boolean;
  setColoredCursor: (on: boolean) => void;
  hoverInvert: boolean;
  setHoverInvert: (on: boolean) => void;
}

const MouseContext = createContext<MouseContextValue | null>(null);

export function MouseProvider({ children }: { children: ReactNode }) {
  const [coloredCursor, setCursorState] = useState(() => read(CURSOR_KEY, true));
  const [hoverInvert, setInvertState] = useState(() => read(INVERT_KEY, false));

  const setColoredCursor = useCallback((on: boolean) => {
    setCursorState(on);
    write(CURSOR_KEY, on);
  }, []);
  const setHoverInvert = useCallback((on: boolean) => {
    setInvertState(on);
    write(INVERT_KEY, on);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-cursor", coloredCursor ? "on" : "off");
  }, [coloredCursor]);
  useEffect(() => {
    document.documentElement.setAttribute("data-hover-invert", hoverInvert ? "on" : "off");
  }, [hoverInvert]);

  const value = useMemo(
    () => ({ coloredCursor, setColoredCursor, hoverInvert, setHoverInvert }),
    [coloredCursor, setColoredCursor, hoverInvert, setHoverInvert],
  );
  return <MouseContext.Provider value={value}>{children}</MouseContext.Provider>;
}

export function useMouseSettings(): MouseContextValue {
  const ctx = useContext(MouseContext);
  if (!ctx) throw new Error("useMouseSettings must be used inside MouseProvider");
  return ctx;
}
