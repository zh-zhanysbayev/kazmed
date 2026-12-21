import {
  Accessibility,
  BriefcaseMedical,
  Droplet,
  FlaskConical,
  ScanLine,
  Scissors,
  Stethoscope,
  Syringe,
  type LucideIcon,
} from "lucide-react";
import type { CategoryId } from "@/data/products";

/**
 * Связь «категория → акцент» живёт здесь, а не в src/data.
 * Классы Tailwind записаны целыми строками, чтобы сборка их нашла.
 * Цвета акцентов (--cat-*) заданы в src/index.css для светлой, контрастной и тёмной темы.
 * Это единственный источник иконок категорий: Home, боковая панель, карточки и страница товара берут их отсюда.
 */
export interface CategoryStyle {
  accent: "violet" | "orange" | "pink" | "blue" | "emerald";
  icon: LucideIcon;
  /** Цвет иконки и текста акцента */
  text: string;
  /** Чип: подложка того же цвета с прозрачностью около 15 %; класс `chip` нужен режиму «Инверсия при наведении» */
  chip: string;
  /** Градиент блока «Фото готовится» */
  gradient: string;
  /** Подъём, рамка и свечение (тёмная тема) / тень (светлая) при наведении */
  hover: string;
}

const lift = "motion-safe:transition-all motion-safe:duration-200 motion-safe:hover:-translate-y-1";

export const categoryStyles: Record<CategoryId, CategoryStyle> = {
  consumables: {
    accent: "orange",
    icon: Syringe,
    text: "text-cat-orange",
    chip: "chip bg-cat-orange/15 text-cat-orange",
    gradient: "bg-gradient-to-br from-cat-orange/30 via-cat-orange/10 to-transparent",
    hover: `${lift} hover:border-cat-orange/70 hover:shadow-[0_14px_32px_-10px_color-mix(in_oklab,var(--cat-orange)_60%,transparent)] dark:hover:shadow-[0_0_34px_-4px_color-mix(in_oklab,var(--cat-orange)_55%,transparent)]`,
  },
  diagnostics: {
    accent: "blue",
    icon: Stethoscope,
    text: "text-cat-blue",
    chip: "chip bg-cat-blue/15 text-cat-blue",
    gradient: "bg-gradient-to-br from-cat-blue/30 via-cat-blue/10 to-transparent",
    hover: `${lift} hover:border-cat-blue/70 hover:shadow-[0_14px_32px_-10px_color-mix(in_oklab,var(--cat-blue)_60%,transparent)] dark:hover:shadow-[0_0_34px_-4px_color-mix(in_oklab,var(--cat-blue)_55%,transparent)]`,
  },
  laboratory: {
    accent: "violet",
    icon: FlaskConical,
    text: "text-cat-violet",
    chip: "chip bg-cat-violet/15 text-cat-violet",
    gradient: "bg-gradient-to-br from-cat-violet/30 via-cat-violet/10 to-transparent",
    hover: `${lift} hover:border-cat-violet/70 hover:shadow-[0_14px_32px_-10px_color-mix(in_oklab,var(--cat-violet)_60%,transparent)] dark:hover:shadow-[0_0_34px_-4px_color-mix(in_oklab,var(--cat-violet)_55%,transparent)]`,
  },
  imaging: {
    accent: "pink",
    icon: ScanLine,
    text: "text-cat-pink",
    chip: "chip bg-cat-pink/15 text-cat-pink",
    gradient: "bg-gradient-to-br from-cat-pink/30 via-cat-pink/10 to-transparent",
    hover: `${lift} hover:border-cat-pink/70 hover:shadow-[0_14px_32px_-10px_color-mix(in_oklab,var(--cat-pink)_60%,transparent)] dark:hover:shadow-[0_0_34px_-4px_color-mix(in_oklab,var(--cat-pink)_55%,transparent)]`,
  },
  rehab: {
    accent: "emerald",
    icon: Accessibility,
    text: "text-cat-emerald",
    chip: "chip bg-cat-emerald/15 text-cat-emerald",
    gradient: "bg-gradient-to-br from-cat-emerald/30 via-cat-emerald/10 to-transparent",
    hover: `${lift} hover:border-cat-emerald/70 hover:shadow-[0_14px_32px_-10px_color-mix(in_oklab,var(--cat-emerald)_60%,transparent)] dark:hover:shadow-[0_0_34px_-4px_color-mix(in_oklab,var(--cat-emerald)_55%,transparent)]`,
  },
  "first-aid": {
    accent: "orange",
    icon: BriefcaseMedical,
    text: "text-cat-orange",
    chip: "chip bg-cat-orange/15 text-cat-orange",
    gradient: "bg-gradient-to-br from-cat-orange/30 via-cat-orange/10 to-transparent",
    hover: `${lift} hover:border-cat-orange/70 hover:shadow-[0_14px_32px_-10px_color-mix(in_oklab,var(--cat-orange)_60%,transparent)] dark:hover:shadow-[0_0_34px_-4px_color-mix(in_oklab,var(--cat-orange)_55%,transparent)]`,
  },
  surgery: {
    accent: "violet",
    icon: Scissors,
    text: "text-cat-violet",
    chip: "chip bg-cat-violet/15 text-cat-violet",
    gradient: "bg-gradient-to-br from-cat-violet/30 via-cat-violet/10 to-transparent",
    hover: `${lift} hover:border-cat-violet/70 hover:shadow-[0_14px_32px_-10px_color-mix(in_oklab,var(--cat-violet)_60%,transparent)] dark:hover:shadow-[0_0_34px_-4px_color-mix(in_oklab,var(--cat-violet)_55%,transparent)]`,
  },
  solutions: {
    accent: "blue",
    icon: Droplet,
    text: "text-cat-blue",
    chip: "chip bg-cat-blue/15 text-cat-blue",
    gradient: "bg-gradient-to-br from-cat-blue/30 via-cat-blue/10 to-transparent",
    hover: `${lift} hover:border-cat-blue/70 hover:shadow-[0_14px_32px_-10px_color-mix(in_oklab,var(--cat-blue)_60%,transparent)] dark:hover:shadow-[0_0_34px_-4px_color-mix(in_oklab,var(--cat-blue)_55%,transparent)]`,
  },
};

export function getCategoryStyle(id: CategoryId): CategoryStyle {
  return categoryStyles[id];
}
