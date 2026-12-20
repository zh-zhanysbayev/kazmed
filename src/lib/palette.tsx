import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type PaletteId = "clinic" | "ocean" | "lilac" | "sunset";

export const palettes: { id: PaletteId; label: string; swatch: string }[] = [
  { id: "clinic", label: "Клиника", swatch: "#0f766e" },
  { id: "ocean", label: "Океан", swatch: "#1d4ed8" },
  { id: "lilac", label: "Сирень", swatch: "#6d28d9" },
  { id: "sunset", label: "Закат", swatch: "#c2410c" },
];

const STORAGE_KEY = "kazmed-palette";

function readPalette(): PaletteId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (palettes.some((p) => p.id === raw)) return raw as PaletteId;
  } catch {
    // localStorage недоступен
  }
  return "clinic";
}

function applyPalette(id: PaletteId) {
  if (id === "clinic") document.documentElement.removeAttribute("data-palette");
  else document.documentElement.setAttribute("data-palette", id);
}

interface PaletteContextValue {
  palette: PaletteId;
  setPalette: (id: PaletteId) => void;
}

const PaletteContext = createContext<PaletteContextValue | null>(null);

export function PaletteProvider({ children }: { children: ReactNode }) {
  const [palette, setPaletteState] = useState<PaletteId>(readPalette);

  const setPalette = useCallback((next: PaletteId) => {
    setPaletteState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // выбор живёт только до перезагрузки
    }
  }, []);

  useEffect(() => applyPalette(palette), [palette]);

  const value = useMemo(() => ({ palette, setPalette }), [palette, setPalette]);
  return <PaletteContext.Provider value={value}>{children}</PaletteContext.Provider>;
}

export function usePalette(): PaletteContextValue {
  const ctx = useContext(PaletteContext);
  if (!ctx) throw new Error("usePalette must be used inside PaletteProvider");
  return ctx;
}
