import type { ComponentType, SVGProps } from "react";
import { Boxes, Mail, Search, ShoppingCart, Rocket, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { GithubIcon, TelegramIcon, WhatsappIcon } from "@/components/BrandIcons";
import { Reveal } from "@/components/Reveal";
import { contacts, type Contact, type ContactId } from "@/data/contacts";
import { cn } from "@/lib/utils";

type IconType = ComponentType<SVGProps<SVGSVGElement>> | LucideIcon;

const contactIcons: Record<ContactId, IconType> = {
  github: GithubIcon,
  telegram: TelegramIcon,
  whatsapp: WhatsappIcon,
  email: Mail,
};

const features: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Boxes, title: "Каталог", text: "Товары по категориям с карточками и ценами в тенге." },
  { icon: Search, title: "Поиск", text: "Поиск по названию и описанию, фильтр по категории." },
  { icon: ShoppingCart, title: "Корзина", text: "Количество и итог считаются кодом; корзина хранится в браузере." },
];

const pillBase =
  "pill inline-flex h-10 items-center gap-2 rounded-full border bg-muted px-4 text-sm font-medium text-foreground";

/** «Пилюля» контакта: с url — ссылка, без url — неактивна с пометкой «скоро». */
function ContactPill({ contact }: { contact: Contact }) {
  const Icon = contactIcons[contact.id];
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
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">скоро</span>
    </span>
  );
}

export function About() {
  return (
    <div className="space-y-12">
      <section className="max-w-3xl space-y-5">
        <h1 className="text-3xl sm:text-4xl">О нас</h1>
        <p className="text-lg text-foreground/80">
          KazMed — учебный демо-проект каталога медицинских товаров и оборудования для Казахстана. Это не
          магазин: товары, описания и цены демонстрационные, купить здесь ничего нельзя.
        </p>
      </section>

      <section className="space-y-5" aria-labelledby="about-features">
        <h2 id="about-features" className="text-2xl">
          Что делает сайт
        </h2>
        <div className="grid gap-5 sm:grid-cols-3">
          {features.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} index={i} className="h-full">
              <Card className="h-full gap-3 p-5">
                <span className="chip flex size-10 items-center justify-center rounded-lg bg-cat-blue/15 text-cat-blue">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="text-sm text-muted-foreground">{text}</p>
              </Card>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="space-y-5" aria-labelledby="about-deploy">
        <h2 id="about-deploy" className="text-2xl">
          Как это выкладывается
        </h2>
        <Card className="flex-row items-start gap-3 p-5">
          <span className="chip flex size-10 shrink-0 items-center justify-center rounded-lg bg-cat-violet/15 text-cat-violet">
            <Rocket className="size-5" aria-hidden="true" />
          </span>
          <p className="text-sm text-muted-foreground sm:text-base">
            Код лежит на GitHub; каждый push в ветку main собирается и выкладывается на Cloudflare
            автоматически.
          </p>
        </Card>
      </section>

      <section className="space-y-5" aria-labelledby="about-contacts">
        <h2 id="about-contacts" className="text-2xl">
          Контакты
        </h2>
        <ul className="flex flex-wrap gap-3">
          {contacts.map((c) => (
            <li key={c.id}>
              <ContactPill contact={c} />
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">
          Пока доступен только GitHub; остальные каналы появятся позже.
        </p>
      </section>
    </div>
  );
}
