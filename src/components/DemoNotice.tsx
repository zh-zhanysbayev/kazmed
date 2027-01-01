import { useState } from "react";
import { Button } from "@/components/ui/button";
import { showDemoNotice } from "@/config/mode";
import { useI18n } from "@/i18n";

const CLOSED_KEY = "kazmed-demo-notice-closed";

function readClosed(): boolean {
  try {
    return sessionStorage.getItem(CLOSED_KEY) === "1";
  } catch {
    return false;
  }
}

function saveClosed() {
  try {
    sessionStorage.setItem(CLOSED_KEY, "1");
  } catch {
    // без sessionStorage плашка вернётся после перезагрузки: безвредно
  }
}

/**
 * Плашка при открытии сайта (слой 0, 0.50): «Сайт в разработке. Часть данных демонстрационная.»
 * Единственная видимая надпись о демо-данных: значков «демо» у записей нет. Выключается SHOW_DEMO_NOTICE
 * (src/config/mode.ts). Кнопка «Понятно» закрывает на сессию. Стоит в Layout, поэтому в /staff её нет.
 */
export function DemoNotice() {
  const { t } = useI18n();
  const [closed, setClosed] = useState(readClosed);
  if (!showDemoNotice() || closed) return null;
  return (
    <div
      role="region"
      aria-label={t("notice.label")}
      data-demo-notice=""
      className="border-b-2 border-primary bg-primary px-4 py-4 text-primary-foreground sm:px-6"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-lg font-semibold sm:text-xl">{t("notice.text")}</p>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="shrink-0 self-start text-base sm:self-auto"
          onClick={() => {
            saveClosed();
            setClosed(true);
          }}
        >
          {t("notice.ok")}
        </Button>
      </div>
    </div>
  );
}
