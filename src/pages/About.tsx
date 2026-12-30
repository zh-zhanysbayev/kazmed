import type { ComponentType, SVGProps } from "react";
import { Boxes, Mail, Search, ShoppingCart, Rocket, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { GithubIcon, TelegramIcon, WhatsappIcon } from "@/components/BrandIcons";
import { Reveal } from "@/components/Reveal";
import { contacts, type Contact, type ContactId } from "@/data/contacts";
import { COMPANY_LEGEND, COMPANY_SLOGAN } from "@/data/company";
import { firms } from "@/data/firms";
import { products } from "@/data/products";
import { FirmInfo, FirmMonogram } from "@/components/FirmInfo";
import { useI18n, type MessageKey } from "@/i18n";
import { cn } from "@/lib/utils";

type IconType = ComponentType<SVGProps<SVGSVGElement>> | LucideIcon;

const contactIcons: Record<ContactId, IconType> = {
  github: GithubIcon,
  telegram: TelegramIcon,
  whatsapp: WhatsappIcon,
  email: Mail,
};

const features: { icon: LucideIcon; title: MessageKey; text: MessageKey }[] = [
  { icon: Boxes, title: "nav.catalog", text: "about.featureCatalog" },
  { icon: Search, title: "catalog.search", text: "about.featureSearch" },
  { icon: ShoppingCart, title: "nav.cart", text: "about.featureCart" },
];

const pillBase =
  "pill inline-flex h-10 items-center gap-2 rounded-full border bg-muted px-4 text-sm font-medium text-foreground";

/** «Пилюля» контакта: с url — ссылка, без url — неактивна с пометкой «скоро». */
function ContactPill({ contact }: { contact: Contact }) {
  const Icon = contactIcons[contact.id];
  const { t } = useI18n();
  if (contact.url) {
    return (
      <a
        href={contact.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          pillBase,
          "inv transition-colors duration-200 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:hover:-translate-y-0.5",
        )}
      >
        <Icon className="size-5 shrink-0" aria-hidden="true" />
        {contact.label}
      </a>
    );
  }
  return (
    <span
      role="link"
      aria-disabled="true"
      className={cn(pillBase, "cursor-default border-dashed bg-transparent text-muted-foreground select-none")}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {contact.label}
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{t("about.soon")}</span>
    </span>
  );
}

export function About() {
  const { t, lang } = useI18n();
  return (
    <div className="space-y-12">
      <section className="max-w-3xl space-y-5">
        <h1 className="text-3xl sm:text-4xl">{t("nav.about")}</h1>
        <p className="text-lg text-foreground/80">
          {t("about.intro")}
        </p>
      </section>

      <section className="max-w-3xl space-y-4" aria-labelledby="about-company" data-about-company="">
        <h2 id="about-company" className="text-2xl">
          {t("about.companyTitle")}
        </h2>
        <p className="text-lg font-semibold text-foreground" data-company-slogan="">
          {COMPANY_SLOGAN}
        </p>
        {COMPANY_LEGEND.map((paragraph) => (
          <p key={paragraph} className="text-base text-foreground/80">
            {paragraph}
          </p>
        ))}
        <p className="text-sm text-muted-foreground" data-noo-note="">
          {t("about.nooNote")} {t("about.companyDemo")}
        </p>
        {lang !== "ru" && <p className="text-sm text-muted-foreground italic">{t("about.companyRu")}</p>}
      </section>

      <section className="space-y-5" aria-labelledby="about-firms" data-about-firms="">
        <h2 id="about-firms" className="text-2xl">
          {t("about.firmsTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("about.firmsNote")}</p>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("about.firmsTitle")}</caption>
            <thead className="bg-muted text-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">{t("about.firmName")}</th>
                <th scope="col" className="px-4 py-3 font-medium">{t("about.firmCountry")}</th>
                <th scope="col" className="px-4 py-3 font-medium">{t("about.firmCity")}</th>
                <th scope="col" className="px-4 py-3 font-medium">{t("about.firmYear")}</th>
                <th scope="col" className="px-4 py-3 font-medium">{t("about.firmProducts")}</th>
              </tr>
            </thead>
            <tbody>
              {firms.map((firm) => (
                <tr key={firm.id} className="border-t align-top">
                  <th scope="row" className="px-4 py-3 font-medium">
                    <span className="flex items-center gap-2">
                      <FirmMonogram firm={firm} />
                      {firm.name}
                    </span>
                  </th>
                  <td className="px-4 py-3">{firm.country}</td>
                  <td className="px-4 py-3">{firm.city}</td>
                  <td className="px-4 py-3">{firm.year}</td>
                  <td className="px-4 py-3">{products.filter((p) => p.firmId === firm.id).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="grid gap-4 md:grid-cols-2">
          {firms.map((firm) => (
            <li key={firm.id} className="rounded-lg border p-4">
              <FirmInfo firmId={firm.id} />
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-5" aria-labelledby="about-features">
        <h2 id="about-features" className="text-2xl">
          {t("about.featuresTitle")}
        </h2>
        <div className="grid gap-5 sm:grid-cols-3">
          {features.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} index={i} className="h-full">
              <Card className="h-full gap-3 p-5">
                <span className="chip flex size-10 items-center justify-center rounded-lg bg-cat-blue/15 text-cat-blue">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="text-base font-semibold">{t(title)}</h3>
                <p className="text-sm text-muted-foreground">{t(text)}</p>
              </Card>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="space-y-5" aria-labelledby="about-deploy">
        <h2 id="about-deploy" className="text-2xl">
          {t("about.deployTitle")}
        </h2>
        <Card className="flex-row items-start gap-3 p-5">
          <span className="chip flex size-10 shrink-0 items-center justify-center rounded-lg bg-cat-violet/15 text-cat-violet">
            <Rocket className="size-5" aria-hidden="true" />
          </span>
          <p className="text-sm text-muted-foreground sm:text-base">
            {t("about.deployText")}
          </p>
        </Card>
      </section>

      <section className="space-y-5" aria-labelledby="about-contacts">
        <h2 id="about-contacts" className="text-2xl">
          {t("about.contactsTitle")}
        </h2>
        <ul className="flex flex-wrap gap-3">
          {contacts.map((c) => (
            <li key={c.id}>
              <ContactPill contact={c} />
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">
          {t("about.contactsNote")}
        </p>
      </section>
    </div>
  );
}
