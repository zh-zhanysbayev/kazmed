import { Link } from "react-router";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/i18n";
import { getProduct } from "@/data/products";
import { photoCredits, type PhotoCredit } from "@/data/photo-credits";
import { usePhotoVersions } from "@/lib/product-photos";

const linkClass = "rounded-lg font-medium text-primary underline underline-offset-4";

export function Credits() {
  const { t, l } = useI18n();
  const replaced = usePhotoVersions();
  // У товара с заменой фото (проход 0.36) показывается то же, что у generated: true, а не Wikimedia: чужому автору нельзя приписать сгенерированную картинку.
  // Заменённые товары, которых нет в photoCredits, добавляются в конец.
  const credits: PhotoCredit[] = [
    ...photoCredits.map((credit): PhotoCredit => (replaced[credit.productId] !== undefined ? { productId: credit.productId, generated: true } : credit)),
    ...Object.keys(replaced)
      .filter((id) => !photoCredits.some((credit) => credit.productId === id))
      .map((productId): PhotoCredit => ({ productId, generated: true })),
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">{t("credits.title")}</h1>
      <p className="max-w-3xl text-muted-foreground">{t("credits.note")}</p>
      <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {credits.map((credit) => {
          const product = getProduct(credit.productId);
          if (!product) return null;
          return (
            <li key={credit.productId} data-credit-row={credit.productId} className="min-w-0">
              <Card className="h-full gap-3 p-5 [overflow-wrap:anywhere]">
                <h2 className="text-base leading-snug font-semibold">
                  <Link to={`/product/${product.id}`} className="hover:text-primary">
                    {l(product.name)}
                  </Link>
                </h2>
                {credit.generated ? (
                  <p data-credit-generated="" className="text-sm">
                    {t("credits.generated")}
                  </p>
                ) : (
                  <dl className="space-y-2 text-sm">
                    <div>
                      <dt className="text-muted-foreground">{t("credits.file")}</dt>
                      <dd>{credit.file}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("credits.author")}</dt>
                      <dd>{credit.author}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("credits.license")}</dt>
                      <dd>
                        <a
                          data-credit-license=""
                          href={credit.licenseUrl ?? credit.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={linkClass}
                        >
                          {credit.license}
                        </a>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t("credits.source")}</dt>
                      <dd>
                        <a
                          data-credit-source=""
                          href={credit.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={linkClass}
                        >
                          {t("credits.sourceLink")}
                        </a>
                      </dd>
                    </div>
                  </dl>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
