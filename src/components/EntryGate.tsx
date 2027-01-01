import { useState } from "react";
import { useNavigate } from "react-router";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { showDemoNotice } from "@/config/mode";
import { useI18n } from "@/i18n";
import { readEntryConfirmed, saveEntryConfirmed } from "@/lib/entry-gate";

/**
 * Окно входа (0.51, вместо плашки 0.50). Блокирующее: фокус внутри, фон не активен, Esc и щелчок по фону не закрывают.
 * «Да» запоминает подтверждение на сессию (sessionStorage) и закрывает окно; «Нет» ведёт на /left.
 * Это единственное место сайта, где сказано про демонстрационный характер сайта (тексты в словарях, ключи gate.*).
 * Выключается SHOW_DEMO_NOTICE (src/config/mode.ts). Стоит в Layout, поэтому в /staff и на /left его нет.
 */
export function EntryGate() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [confirmed, setConfirmed] = useState(readEntryConfirmed);
  const [more, setMore] = useState(false);
  if (!showDemoNotice() || confirmed) return null;

  const buttonClass = "h-14 min-w-36 flex-1 px-8 text-xl font-semibold";
  return (
    <DialogPrimitive.Root open modal>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay data-entry-gate-overlay="" className="fixed inset-0 z-[100] bg-background/90 backdrop-blur-sm" />
        <DialogPrimitive.Content
          role="dialog"
          aria-modal="true"
          data-entry-gate=""
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed top-1/2 left-1/2 z-[100] flex max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-xl border-2 border-foreground bg-background p-5 text-foreground shadow-lg sm:p-7"
        >
          <DialogPrimitive.Title className="text-2xl font-bold sm:text-3xl">{t("gate.title")}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="text-lg sm:text-xl">{t("gate.text")}</DialogPrimitive.Description>
          <div>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-12 text-lg"
              aria-expanded={more}
              aria-controls="entry-gate-details"
              onClick={() => setMore((value) => !value)}
            >
              {more ? t("gate.less") : t("gate.more")}
            </Button>
            {more && (
              <p id="entry-gate-details" data-entry-gate-details="" className="mt-3 text-base sm:text-lg">
                {t("gate.details")}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-4">
            <Button
              type="button"
              size="lg"
              className={buttonClass}
              data-gate-yes=""
              onClick={() => {
                saveEntryConfirmed();
                setConfirmed(true);
              }}
            >
              {t("gate.yes")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className={`${buttonClass} border-2 border-foreground`}
              data-gate-no=""
              onClick={() => navigate("/left")}
            >
              {t("gate.no")}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
