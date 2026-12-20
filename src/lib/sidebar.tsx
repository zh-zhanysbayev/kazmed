import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "kazmed-sidebar-pinned";

function readPinned(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function applyPinned(pinned: boolean) {
  if (pinned) document.documentElement.setAttribute("data-sidebar", "pinned");
  else document.documentElement.removeAttribute("data-sidebar");
}

interface SidebarContextValue {
  /** Закреплена ли панель (только от 1024 px) */
  pinned: boolean;
  setPinned: (pinned: boolean) => void;
  /** Выдвинута ли незакреплённая панель */
  open: boolean;
  setOpen: (open: boolean) => void;
}

const SidebarContext = createContext<SidebarContextValue | null>(null);

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [pinned, setPinnedState] = useState<boolean>(readPinned);
  const [open, setOpen] = useState(false);

  const setPinned = useCallback((next: boolean) => {
    setPinnedState(next);
    setOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // выбор живёт только до перезагрузки
    }
  }, []);

  useEffect(() => applyPinned(pinned), [pinned]);

  const value = useMemo(
    () => ({ pinned, setPinned, open, setOpen }),
    [pinned, setPinned, open],
  );
  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebar(): SidebarContextValue {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error("useSidebar must be used inside SidebarProvider");
  return ctx;
}
