import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/** Три темы. Режима «как в системе» нет: система учитывается только один раз при первом входе. */
export type ThemeChoice = "light" | "contrast" | "dark";

const STORAGE_KEY = "kazmed-theme";

function systemChoice(): ThemeChoice {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * Явный выбор из localStorage. Значение `system` (старый формат) и отсутствие значения
 * означают «выбрать по prefers-color-scheme один раз и не сохранять».
 */
function readChoice(): ThemeChoice {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "contrast" || raw === "dark") return raw;
    if (raw !== null) localStorage.removeItem(STORAGE_KEY);
  } catch {
    // localStorage недоступен
  }
  return systemChoice();
}

/** Тёмная — класс `.dark`; контрастная — data-theme="contrast" (она светлая, без `.dark`). */
function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  root.classList.toggle("dark", choice === "dark");
  root.setAttribute("data-theme", choice);
}

interface ThemeContextValue {
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(readChoice);

  const setChoice = useCallback((next: ThemeChoice) => {
    setChoiceState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // выбор живёт только до перезагрузки
    }
  }, []);

  useEffect(() => applyTheme(choice), [choice]);

  const value = useMemo(() => ({ choice, setChoice }), [choice, setChoice]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
