import { useI18n } from "@/i18n";

export function NotFound() {
  const { t } = useI18n();
  return <p className="text-muted-foreground">{t("notFound.text")}</p>;
}
