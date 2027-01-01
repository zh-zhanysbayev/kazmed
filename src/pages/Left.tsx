import { useEffect } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { AUTHOR_SITE_URL } from "@/config/mode";
import { useI18n } from "@/i18n";
import { clearEntryConfirmed } from "@/lib/entry-gate";

/** Служебная страница: не должна индексироваться (meta robots, как у /staff) */
function useNoindex() {
  useEffect(() => {
    let meta = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = meta === null;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "robots";
      document.head.appendChild(meta);
    }
    const previousContent = meta.content;
    meta.content = "noindex";
    return () => {
      if (created) meta.remove();
      else meta.content = previousContent;
    };
  }, []);
}

/**
 * Мини-страница «Вход закрыт» (0.51): сюда ведёт «Нет» в окне входа. Отдельный маршрут без Layout
 * (без боковой панели, шапки, окна входа и окна консультанта).
 */
export function Left() {
  const { t } = useI18n();
  const navigate = useNavigate();
  useNoindex();
  const buttonClass = "h-14 min-w-40 flex-1 px-8 text-xl font-semibold";
  return (
    <main data-left-page="" className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center gap-8 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">{t("left.title")}</h1>
      <p className="text-lg sm:text-xl">{t("left.text")}</p>
      <div className="flex flex-wrap gap-4">
        <Button
          type="button"
          size="lg"
          className={buttonClass}
          onClick={() => {
            clearEntryConfirmed();
            navigate("/");
          }}
        >
          {t("left.back")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className={`${buttonClass} border-2 border-foreground`}
          onClick={() => window.location.replace("about:blank")}
        >
          {t("left.leave")}
        </Button>
      </div>
      {AUTHOR_SITE_URL !== "" && (
        <section data-author-projects="" className="space-y-3 border-t pt-6">
          <h2 className="text-2xl font-semibold">{t("left.otherTitle")}</h2>
          <a
            href={AUTHOR_SITE_URL}
            rel="noopener noreferrer"
            className="text-lg font-medium text-primary underline underline-offset-4 sm:text-xl"
          >
            {t("left.otherLink")}
          </a>
        </section>
      )}
    </main>
  );
}
