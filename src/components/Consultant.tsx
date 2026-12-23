import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useI18n } from "@/i18n";
import { useConsultantChat } from "@/lib/consultant";
import { ConsultantWindow } from "./ConsultantWindow";

const OPENED_KEY = "kazmed-assistant-opened";
const WIGGLE_PERIOD_MS = 30_000;

function readOpened(): boolean {
  try {
    return sessionStorage.getItem(OPENED_KEY) === "1";
  } catch {
    return false;
  }
}

function saveOpened() {
  try {
    sessionStorage.setItem(OPENED_KEY, "1");
  } catch {
    // флаг живёт до перезагрузки
  }
}

/** Короткое колебание значка (около секунды). При prefers-reduced-motion его нет. */
function wiggle(element: HTMLElement | null) {
  if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  element.animate(
    [0, -14, 12, -9, 6, -3, 0].map((angle) => ({ transform: `rotate(${angle}deg)` })),
    { duration: 1000, easing: "ease-in-out" },
  );
}

/**
 * Кнопка консультанта внизу справа и его окно. Окно — Sheet справа на всех ширинах
 * (на телефоне во всю ширину): компонент уже есть в проекте, длинному журналу вызовов нужна вся высота.
 */
export function Consultant() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(readOpened);
  const openRef = useRef(open);
  const iconRef = useRef<HTMLSpanElement>(null);
  const isOpen = useCallback(() => openRef.current, []);
  const chat = useConsultantChat(isOpen);
  const { unread, markRead } = chat;

  function onOpenChange(next: boolean) {
    openRef.current = next;
    setOpen(next);
    if (next) {
      markRead();
      setOpened(true);
      saveOpened();
    }
  }

  // Пока окно ни разу не открывали, значок напоминает о себе
  useEffect(() => {
    if (opened) return;
    const timer = window.setInterval(() => wiggle(iconRef.current), WIGGLE_PERIOD_MS);
    return () => window.clearInterval(timer);
  }, [opened]);

  useEffect(() => {
    if (unread) wiggle(iconRef.current);
  }, [unread]);

  const label = t(unread ? "consult.openUnread" : "consult.open");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <div className="fixed right-4 bottom-4 z-40 max-w-[calc(100vw-1.5rem)]">
        <SheetTrigger asChild>
          <Button
            size="icon"
            className="size-12 rounded-full shadow-soft-lg"
            aria-label={label}
            title={label}
            data-consultant-button=""
          >
            <span ref={iconRef} className="flex">
              <MessageCircle className="size-6" aria-hidden="true" />
            </span>
            {unread && (
              <span
                data-unread=""
                aria-hidden="true"
                className="inv-keep absolute top-0 right-0 size-3 rounded-full bg-destructive ring-2 ring-background"
              />
            )}
          </Button>
        </SheetTrigger>
      </div>
      <SheetContent
        side="right"
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        // Фокус сразу в поле вопроса, а не на первой кнопке окна
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement | null)?.querySelector("textarea")?.focus();
        }}
      >
        <ConsultantWindow chat={chat} onClose={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}
