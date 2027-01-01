// ДЕМО-ДАННЫЕ: названия, описания и цены ниже вымышлены для учебного проекта
// и не являются реальным прайс-листом. Цены указаны в тенге (KZT), целыми числами.

import type { Localized } from "../i18n/lang";
import type { OrderRule } from "./order-rules";
import { newProducts } from "./products-new";
import { pricedProducts } from "./products-priced";

export type CategoryId =
  | "consumables"
  | "diagnostics"
  | "laboratory"
  | "imaging"
  | "rehab"
  | "first-aid"
  | "surgery"
  | "solutions"
  | "sterilization"
  | "cardiology"
  | "orthopedics"
  | "ent"
  | "ophthalmology"
  | "dentistry"
  | "pediatrics"
  | "ppe"
  | "patient-care"
  | "anesthesiology"
  | "veterinary";

export interface Category {
  id: CategoryId;
  name: Localized;
  description: Localized;
}

/**
 * Поля правила отпуска, которые вариант может переопределить (проход V1, 0.26). Не заданное берётся у товара
 * (`ORDER_RULES[product.id]`); у варианта `default` правила всегда товарные.
 * Если у товара правила отпуска нет, `rules` варианта должно быть полным (unit, priceBasis, minQty, step).
 */
export type VariantRules = Partial<Pick<OrderRule, "unit" | "priceBasis" | "minQty" | "step" | "inPack" | "inBox" | "container">>;

/** Поля, допустимые в `ProductVariant.rules` (проверка данных: лишнее поле = ошибка) */
export const VARIANT_RULE_FIELDS = ["unit", "priceBasis", "minQty", "step", "inPack", "inBox", "container"] as const;

/**
 * Вариант товара: размер, объём, модификация (S/M/L/XL, 1/2/5 мл, КТ 16/64 среза).
 * Товар без `variants` ведёт себя как с единственным неявным вариантом `default` без подписи.
 */
export interface ProductVariant {
  /** Латиница, цифры, дефис; без `::` (разделитель ключа строки `productId::variantId`) */
  variantId: string;
  /** Чёткая подпись на трёх языках: «КТ, 64 среза», а не «64» */
  label: Localized;
  /** Цена в тенге в тех же единицах, что `Product.price` (за единицу каталога), целое число */
  price: number;
  /** Явный порядок показа (не алфавитный): S=10, M=20, L=30, XL=40 */
  sortOrder: number;
  /** Частичное переопределение правила отпуска товара */
  rules?: VariantRules;
}

/** Вид связи между карточками (catalog_rules 24.12.2026, п. 2): расходник или аксессуар, аналог, комплект кабинета, сервис */
export type ProductLinkKind = "consumable" | "alternative" | "kit" | "service";
export const PRODUCT_LINK_KINDS: readonly ProductLinkKind[] = ["consumable", "alternative", "kit", "service"];

/** Связь с другой карточкой (id существующей карточки каталога, в том числе с `pending`) */
export interface ProductLink {
  id: string;
  kind: ProductLinkKind;
}

export interface Product {
  id: string;
  name: Localized;
  categoryId: CategoryId;
  /** Фирма-производитель (`src/data/firms.ts`); нет поля = товар без фирмы. Данные демонстрационные */
  firmId?: string;
  /** Связанные карточки («расходники и сопутствующие» и др.); пока только данные, на сайте не показываются */
  related?: ProductLink[];
  /** Цена в данных автора отсутствовала, цифра — предложение tester (пометка † в легенд-файлах): показывается «цена ориентировочная» */
  priceApprox?: boolean;
  /** Цена в тенге, целое число */
  price: number;
  description: Localized;
  /** Путь к фото или null, пока настоящего фото нет */
  image: string | null;
  /** Дополнительные фото (после главного), если они есть; показываются миниатюрами на странице товара */
  images?: string[];
  /** Демо-карточка: товар не продаётся, в корзину не добавляется */
  demoOnly?: boolean;
  /**
   * Пометка «запись-заглушка» (слой 1, 0.50), отдельная от demoOnly: ставится явно на конкретную запись;
   * нет поля = реальная запись. Фильтр по SHOW_DEMO и удаление поля на выходе: src/data/access.ts
   */
  demo?: true;
  /**
   * Варианты товара (проход V1, 0.26). Нет поля = один неявный вариант `default`.
   * У товара с вариантами `price` остаётся полем совместимости; цену варианта берёт `getVariants`.
   */
  variants?: ProductVariant[];
  /**
   * Псевдонимы для запасного поиска консультанта (проход S1, 0.29): слова, которыми клиент называет товар, но которых нет в названиях
   * («инсулиновый шприц»). Ищутся только когда обычный поиск и транслитерация дали 0; клиенту не показываются и в ответ find_products не попадают.
   */
  aliases?: string[];
}

export const categories: Category[] = [
  {
    id: "consumables",
    name: {
      ru: "Расходные материалы",
      kk: "Шығын материалдары",
      en: "Consumables",
    },
    description: {
      ru: "Шприцы, перчатки, бинты и другое для ежедневной работы.",
      kk: "Күнделікті жұмысқа арналған шприцтер, қолғаптар, бинттер және басқа бұйымдар.",
      en: "Syringes, gloves, bandages and other everyday supplies.",
    },
  },
  {
    id: "diagnostics",
    name: {
      ru: "Диагностика",
      kk: "Диагностика",
      en: "Diagnostics",
    },
    description: {
      ru: "Тонометры, термометры, пульсоксиметры.",
      kk: "Тонометрлер, термометрлер, пульсоксиметрлер.",
      en: "Blood pressure monitors, thermometers, pulse oximeters.",
    },
  },
  {
    id: "laboratory",
    name: {
      ru: "Лабораторное оборудование",
      kk: "Зертханалық жабдық",
      en: "Laboratory equipment",
    },
    description: {
      ru: "Микроскопы, центрифуги, анализаторы.",
      kk: "Микроскоптар, центрифугалар, анализаторлар.",
      en: "Microscopes, centrifuges, analyzers.",
    },
  },
  {
    id: "imaging",
    name: {
      ru: "Визуализация (КТ/МРТ)",
      kk: "Визуализация (КТ/МРТ)",
      en: "Imaging (CT/MRI)",
    },
    description: {
      ru: "Томографы, рентген-аппараты и УЗИ-аппараты для клиник.",
      kk: "Клиникаларға арналған томографтар, рентген және УДЗ аппараттары.",
      en: "CT and MRI scanners, X-ray and ultrasound systems for clinics.",
    },
  },
  {
    id: "rehab",
    name: {
      ru: "Реабилитация и мебель",
      kk: "Оңалту және жиһаз",
      en: "Rehabilitation and furniture",
    },
    description: {
      ru: "Кресла-коляски, кушетки, медицинская мебель.",
      kk: "Кресло-арбалар, кушеткалар, медициналық жиһаз.",
      en: "Wheelchairs, examination couches, medical furniture.",
    },
  },
  {
    id: "first-aid",
    name: {
      ru: "Первая помощь",
      kk: "Алғашқы көмек",
      en: "First aid",
    },
    description: {
      ru: "Аптечки, жгуты, перевязочные средства и шины.",
      kk: "Дәрі қобдишалары, жгуттар, таңу құралдары және шиналар.",
      en: "First aid kits, tourniquets, dressings and splints.",
    },
  },
  {
    id: "surgery",
    name: {
      ru: "Хирургия",
      kk: "Хирургия",
      en: "Surgery",
    },
    description: {
      ru: "Наборы инструментов, скальпели и оснащение операционной.",
      kk: "Аспаптар жиынтықтары, скальпельдер және операция бөлмесінің жабдығы.",
      en: "Instrument sets, scalpels and operating room equipment.",
    },
  },
  {
    id: "solutions",
    name: {
      ru: "Растворы и препараты",
      kk: "Ерітінділер мен препараттар",
      en: "Solutions and preparations",
    },
    description: {
      ru: "Растворы, таблетки и наборы.",
      kk: "Ерітінділер, таблеткалар және жиынтықтар.",
      en: "Solutions, tablets and sets.",
    },
  },
  {
    id: "sterilization",
    name: {
      ru: "Стерилизация и дезинфекция",
      kk: "Зарарсыздандыру және дезинфекция",
      en: "Sterilization and disinfection",
    },
    description: {
      ru: "Биксы, моющие и дезинфицирующие средства для инструментов.",
      kk: "Биксілер, аспаптарға арналған жуу және дезинфекциялау құралдары.",
      en: "Sterilization boxes, instrument detergents and disinfectants.",
    },
  },
  {
    id: "cardiology",
    name: {
      ru: "Кардиология и функциональная диагностика",
      kk: "Кардиология және функционалдық диагностика",
      en: "Cardiology and functional diagnostics",
    },
    description: {
      ru: "ЭКГ, холтеровские мониторы, тонометры.",
      kk: "ЭКГ, Холтер мониторлары, тонометрлер.",
      en: "ECG, Holter monitors, blood pressure monitors.",
    },
  },
  {
    id: "orthopedics",
    name: {
      ru: "Ортопедия и травматология",
      kk: "Ортопедия және травматология",
      en: "Orthopedics and traumatology",
    },
    description: {
      ru: "Костыли и ходунки.",
      kk: "Балдақтар мен жүргіздіргіштер.",
      en: "Crutches and walkers.",
    },
  },
  {
    id: "ent",
    name: {
      ru: "ЛОР",
      kk: "ЛОР",
      en: "ENT",
    },
    description: {
      ru: "Отоскопы, рефлекторы, наборы для промывания уха.",
      kk: "Отоскоптар, рефлекторлар, құлақты шаюға арналған жиынтықтар.",
      en: "Otoscopes, head mirrors, ear irrigation sets.",
    },
  },
  {
    id: "ophthalmology",
    name: {
      ru: "Офтальмология",
      kk: "Офтальмология",
      en: "Ophthalmology",
    },
    description: {
      ru: "Офтальмоскопы, лампы и насадки к ним.",
      kk: "Офтальмоскоптар, шамдар және оларға арналған саптамалар.",
      en: "Ophthalmoscopes, lamps and attachments.",
    },
  },
  {
    id: "dentistry",
    name: {
      ru: "Стоматология",
      kk: "Стоматология",
      en: "Dentistry",
    },
    description: {
      ru: "Наконечники, зеркала и зонды, пломбировочные материалы.",
      kk: "Ұштықтар, айналар мен зондтар, пломбалау материалдары.",
      en: "Handpieces, mirrors and probes, filling materials.",
    },
  },
  {
    id: "pediatrics",
    name: {
      ru: "Педиатрия и неонатология",
      kk: "Педиатрия және неонатология",
      en: "Pediatrics and neonatology",
    },
    description: {
      ru: "Детские весы, ростомеры, пульсоксиметры и небулайзеры.",
      kk: "Балалар таразылары, бойөлшегіштер, пульсоксиметрлер және небулайзерлер.",
      en: "Baby scales, length boards, pulse oximeters and nebulizers.",
    },
  },
  {
    id: "ppe",
    name: {
      ru: "СИЗ и медицинская одежда",
      kk: "ЖҚҚ және медициналық киім",
      en: "PPE and medical clothing",
    },
    description: {
      ru: "Костюмы, халаты, шапочки, очки, щитки и комбинезоны.",
      kk: "Костюмдер, халаттар, қалпақтар, көзілдіріктер, қалқандар және комбинезондар.",
      en: "Suits, gowns, caps, goggles, face shields and coveralls.",
    },
  },
  {
    id: "patient-care",
    name: {
      ru: "Уход за больными и гигиена",
      kk: "Науқастарды күту және гигиена",
      en: "Patient care and hygiene",
    },
    description: {
      ru: "Пелёнки, судна, матрасы, поручни, мочеприёмники и катетеры.",
      kk: "Жаялықтар, құралар, матрастар, тұтқалар, зәр қабылдағыштар және катетерлер.",
      en: "Absorbent pads, bedpans, mattresses, bed rails, urine bags and catheters.",
    },
  },
  {
    id: "anesthesiology",
    name: {
      ru: "Анестезиология и реанимация",
      kk: "Анестезиология және реанимация",
      en: "Anesthesiology and intensive care",
    },
    description: {
      ru: "Мешки Амбу, ларингоскопы, интубация, мониторы и дефибрилляция.",
      kk: "Амбу қапшықтары, ларингоскоптар, интубация, мониторлар және дефибрилляция.",
      en: "Ambu bags, laryngoscopes, intubation, monitors and defibrillation.",
    },
  },
  {
    id: "veterinary",
    name: {
      ru: "Ветеринария",
      kk: "Ветеринария",
      en: "Veterinary",
    },
    description: {
      ru: "Товары для животных.",
      kk: "Жануарларға арналған тауарлар.",
      en: "Supplies for animals.",
    },
  },
];

/**
 * Правило отпуска инсулинового и обычных шприцов (0.47): цена за штуку, отпуск коробкой 5000 шт. (в упаковке 100 шт.).
 * Прежнее правило карточки «Шприц 5 мл» (цена каталога за 100 шт.) пересчитано: 4 500 за 100 шт. = 45 ₸ за штуку.
 */
const SYRINGE_BOX_RULES = {
  unit: "pcs",
  priceBasis: 1,
  minQty: 5000,
  step: 5000,
  inPack: { qty: 100, unit: "pcs" },
  inBox: { qty: 5000, unit: "pcs" },
} as const;

/** Исходные 63 карточки; новые из легенд (0.41) лежат в products-new.ts */
const baseProducts: Product[] = [
  {
    id: "syringe",
    demo: true,
    name: {
      ru: "Шприцы одноразовые",
      kk: "Бір реттік шприцтер",
      en: "Disposable syringes",
    },
    categoryId: "consumables",
    firmId: "lu-xen-sterile",
    /** Цена самого дешёвого варианта (обычный 1 мл), ₸ за штуку */
    price: 37,
    description: {
      ru: "Одноразовые шприцы двух видов: инсулиновые и обычные. Выберите вид и объём.",
      kk: "Екі түрлі бір реттік шприцтер: инсулинді және қарапайым. Түрі мен көлемін таңдаңыз.",
      en: "Single-use syringes of two kinds: insulin and regular. Choose the kind and the volume.",
    },
    image: "/products/syringe.webp",
    aliases: ["инсулиновый шприц"],
    variants: [
      { variantId: "insulin-syringe-1ml", label: { ru: "Инсулиновый 1 мл", kk: "Инсулинді 1 мл", en: "Insulin 1 ml" }, price: 68, sortOrder: 10, rules: SYRINGE_BOX_RULES },
      { variantId: "regular-syringe-1ml", label: { ru: "Обычный 1 мл", kk: "Қарапайым 1 мл", en: "Regular 1 ml" }, price: 37, sortOrder: 20, rules: SYRINGE_BOX_RULES },
      { variantId: "regular-syringe-2ml", label: { ru: "Обычный 2 мл", kk: "Қарапайым 2 мл", en: "Regular 2 ml" }, price: 41, sortOrder: 30, rules: SYRINGE_BOX_RULES },
      { variantId: "regular-syringe-5ml", label: { ru: "Обычный 5 мл", kk: "Қарапайым 5 мл", en: "Regular 5 ml" }, price: 45, sortOrder: 40, rules: SYRINGE_BOX_RULES },
      { variantId: "regular-syringe-10ml", label: { ru: "Обычный 10 мл", kk: "Қарапайым 10 мл", en: "Regular 10 ml" }, price: 48, sortOrder: 50, rules: SYRINGE_BOX_RULES },
      { variantId: "regular-syringe-20ml", label: { ru: "Обычный 20 мл", kk: "Қарапайым 20 мл", en: "Regular 20 ml" }, price: 53, sortOrder: 60, rules: SYRINGE_BOX_RULES },
    ],
  },
  {
    id: "gloves-nitrile",
    demo: true,
    name: {
      ru: "Перчатки нитриловые смотровые",
      kk: "Нитрилді қарау қолғаптары",
      en: "Nitrile examination gloves",
    },
    categoryId: "ppe",
    firmId: "med-protect",
    price: 3800,
    description: {
      ru: "Неопудренные нитриловые перчатки, размеры S–XL. В упаковке 100 шт.",
      kk: "Ұнтақсыз нитрилді қолғаптар, өлшемдері S–XL. Қаптамада 100 дана.",
      en: "Powder-free nitrile gloves, sizes S–XL. 100 pcs per pack.",
    },
    image: "/products/gloves-nitrile.webp",
  },
  {
    id: "tonometer-auto",
    demo: true,
    name: {
      ru: "Тонометр автоматический",
      kk: "Автоматты тонометр",
      en: "Automatic blood pressure monitor",
    },
    categoryId: "cardiology",
    firmId: "biopulse",
    price: 18900,
    description: {
      ru: "Автоматический измеритель давления с манжетой на плечо и памятью на 60 измерений.",
      kk: "Иыққа тағылатын манжетасы және 60 өлшемге арналған жады бар автоматты қан қысымын өлшегіш.",
      en: "Automatic upper-arm blood pressure monitor (tonometer) with memory for 60 readings.",
    },
    image: "/products/tonometer-auto.webp",
  },
  {
    id: "pulse-oximeter",
    demo: true,
    name: {
      ru: "Пульсоксиметр портативный",
      kk: "Портативті пульсоксиметр",
      en: "Portable pulse oximeter",
    },
    categoryId: "diagnostics",
    firmId: "biopulse",
    price: 9500,
    description: {
      ru: "Компактный пульсоксиметр для измерения сатурации и пульса.",
      kk: "Сатурация мен пульсті өлшеуге арналған ықшам пульсоксиметр.",
      en: "Compact pulse oximeter for measuring oxygen saturation and pulse.",
    },
    image: "/products/pulse-oximeter.webp",
  },
  {
    id: "thermometer-ir",
    demo: true,
    name: {
      ru: "Термометр инфракрасный бесконтактный",
      kk: "Жанаспайтын инфрақызыл термометр",
      en: "Non-contact infrared thermometer",
    },
    categoryId: "diagnostics",
    firmId: "biopulse",
    price: 7200,
    description: {
      ru: "Бесконтактное измерение температуры за секунду.",
      kk: "Температураны жанаспай бір секундта өлшейді.",
      en: "Contact-free temperature reading in one second.",
    },
    image: "/products/thermometer-ir.webp",
  },
  {
    id: "microscope-bio",
    demo: true,
    name: {
      ru: "Микроскоп биологический лабораторный",
      kk: "Биологиялық зертханалық микроскоп",
      en: "Biological laboratory microscope",
    },
    categoryId: "laboratory",
    firmId: "hemolab",
    price: 365000,
    description: {
      ru: "Бинокулярный микроскоп с увеличением до 1000x для клинических лабораторий.",
      kk: "Клиникалық зертханаларға арналған, 1000x дейін үлкейтетін бинокулярлы микроскоп.",
      en: "Binocular microscope with up to 1000x magnification for clinical laboratories.",
    },
    image: "/products/microscope-bio.webp",
  },
  {
    id: "centrifuge-lab",
    demo: true,
    name: {
      ru: "Центрифуга лабораторная настольная",
      kk: "Үстел үсті зертханалық центрифуга",
      en: "Benchtop laboratory centrifuge",
    },
    categoryId: "laboratory",
    firmId: "hemolab",
    price: 289000,
    description: {
      ru: "Настольная центрифуга до 4000 об/мин, цифровое управление.",
      kk: "Айналу жиілігі 4000 айн/мин дейінгі үстел үсті центрифугасы, сандық басқару.",
      en: "Benchtop centrifuge up to 4000 rpm with digital controls.",
    },
    image: "/products/centrifuge-lab.webp",
  },
  {
    id: "ultrasound-portable",
    demo: true,
    name: {
      ru: "УЗИ-аппарат портативный",
      kk: "Портативті УДЗ аппараты",
      en: "Portable ultrasound scanner",
    },
    categoryId: "imaging",
    firmId: "energoluch",
    price: 4850000,
    description: {
      ru: "Портативный ультразвуковой сканер с конвексным датчиком.",
      kk: "Конвексті датчигі бар портативті ультрадыбыстық сканер.",
      en: "Portable ultrasound scanner with a convex probe.",
    },
    image: "/products/ultrasound-portable.webp",
  },
  {
    id: "ct-scanner-64",
    demo: true,
    name: {
      ru: "Компьютерный томограф 64 среза",
      kk: "64 кесінділі компьютерлік томограф",
      en: "64-slice CT scanner",
    },
    categoryId: "imaging",
    firmId: "tesla-space",
    price: 285000000,
    description: {
      ru: "Мультиспиральный КТ для многопрофильных клиник. Монтаж и обучение по запросу.",
      kk: "Көпбейінді клиникаларға арналған мультиспиральді КТ. Монтаждау мен оқыту сұраныс бойынша.",
      en: "Multislice CT for multidisciplinary clinics. Installation and training on request.",
    },
    image: "/products/ct-scanner-64.webp",
  },
  {
    id: "mri-scanner-15t",
    demo: true,
    name: {
      ru: "МР-томограф 1.5 Тл",
      kk: "МР-томограф 1.5 Тл",
      en: "1.5 T MRI scanner",
    },
    categoryId: "imaging",
    firmId: "tesla-space",
    price: 520000000,
    description: {
      ru: "Магнитно-резонансный томограф закрытого типа 1.5 Тесла.",
      kk: "1.5 Тесла жабық типті магниттік-резонанстық томограф.",
      en: "Closed-bore 1.5 tesla magnetic resonance scanner.",
    },
    image: "/products/mri-scanner-15t.webp",
  },
  {
    id: "wheelchair-basic",
    demo: true,
    name: {
      ru: "Кресло-коляска складная",
      kk: "Жиналмалы кресло-арба",
      en: "Folding wheelchair",
    },
    categoryId: "rehab",
    firmId: "orthostable",
    price: 62000,
    description: {
      ru: "Складная кресло-коляска со стальной рамой и съёмными подножками.",
      kk: "Болат қаңқалы, алынбалы аяқ тіреуіштері бар жиналмалы кресло-арба.",
      en: "Folding wheelchair with a steel frame and removable footrests.",
    },
    image: "/products/wheelchair-basic.webp",
  },
  {
    id: "exam-couch",
    demo: true,
    name: {
      ru: "Кушетка медицинская смотровая",
      kk: "Медициналық қарау кушеткасы",
      en: "Medical examination couch",
    },
    categoryId: "rehab",
    firmId: "orthostable",
    price: 94000,
    description: {
      ru: "Смотровая кушетка с регулируемым подголовником и влагостойким покрытием.",
      kk: "Реттелетін бас тірегі және ылғалға төзімді жабыны бар қарау кушеткасы.",
      en: "Examination couch with an adjustable headrest and moisture-resistant covering.",
    },
    image: "/products/exam-couch.webp",
  },
  {
    id: "mask-3layer",
    demo: true,
    name: {
      ru: "Маска медицинская 3-слойная",
      kk: "Үш қабатты медициналық маска",
      en: "3-ply medical mask",
    },
    categoryId: "ppe",
    firmId: "med-protect",
    price: 1200,
    description: {
      ru: "Одноразовые медицинские маски на резинках, в упаковке. В упаковке 50 шт.",
      kk: "Резеңке баулы бір реттік медициналық маскалар, қаптамада. Қаптамада 50 дана.",
      en: "Disposable medical masks with ear loops, supplied in a pack. 50 pcs per pack.",
    },
    image: "/products/mask-3layer.webp",
  },
  {
    id: "bandage-sterile",
    demo: true,
    name: {
      ru: "Бинт стерильный",
      kk: "Стерильді бинт",
      en: "Sterile bandage",
    },
    categoryId: "consumables",
    firmId: "lu-xen-sterile",
    price: 350,
    description: {
      ru: "Марлевый бинт в стерильной упаковке.",
      kk: "Стерильді қаптамадағы дәке бинт.",
      en: "Gauze bandage in sterile packaging.",
    },
    image: "/products/bandage-sterile.webp",
  },
  {
    id: "bandage-elastic",
    demo: true,
    name: {
      ru: "Бинт эластичный",
      kk: "Эластикалық бинт",
      en: "Elastic bandage",
    },
    categoryId: "consumables",
    firmId: "lu-xen-sterile",
    price: 900,
    description: {
      ru: "Растяжимый бинт для фиксации повязок.",
      kk: "Таңғышты бекітуге арналған созылмалы бинт.",
      en: "Stretch bandage for holding dressings in place.",
    },
    image: "/products/bandage-elastic.webp",
  },
  {
    id: "wipes-alcohol",
    demo: true,
    name: {
      ru: "Салфетки спиртовые",
      kk: "Спиртті майлықтар",
      en: "Alcohol wipes",
    },
    categoryId: "consumables",
    firmId: "med-protect",
    price: 1100,
    description: {
      ru: "Одноразовые салфетки в индивидуальной упаковке. В упаковке 100 шт.",
      kk: "Жеке қапталған бір реттік майлықтар. Қаптамада 100 дана.",
      en: "Single-use wipes, individually wrapped. 100 pcs per pack.",
    },
    image: "/products/wipes-alcohol.webp",
  },
  {
    id: "stethoscope",
    demo: true,
    name: {
      ru: "Стетоскоп",
      kk: "Стетоскоп",
      en: "Stethoscope",
    },
    categoryId: "diagnostics",
    firmId: "biopulse",
    price: 8500,
    description: {
      ru: "Инструмент для выслушивания сердца и дыхания.",
      kk: "Жүрек пен тыныс дыбыстарын тыңдауға арналған аспап.",
      en: "Instrument for listening to heart and breathing sounds.",
    },
    image: "/products/stethoscope.webp",
  },
  {
    id: "glucometer",
    demo: true,
    name: {
      ru: "Глюкометр",
      kk: "Глюкометр",
      en: "Blood glucose meter",
    },
    categoryId: "diagnostics",
    firmId: "hemolab",
    price: 11500,
    description: {
      ru: "Компактный прибор для измерения уровня глюкозы в крови.",
      kk: "Қандағы глюкоза деңгейін өлшеуге арналған ықшам құрал.",
      en: "Compact device for measuring blood glucose level.",
    },
    image: "/products/glucometer.webp",
  },
  {
    id: "ecg-portable",
    demo: true,
    name: {
      ru: "ЭКГ портативный",
      kk: "Портативті ЭКГ аппараты",
      en: "Portable ECG device",
    },
    categoryId: "cardiology",
    firmId: "biopulse",
    price: 345000,
    description: {
      ru: "Переносной прибор для записи электрокардиограммы.",
      kk: "Электрокардиограмма жазуға арналған тасымалданатын құрал.",
      en: "Portable device for recording an electrocardiogram.",
    },
    image: "/products/ecg-portable.webp",
  },
  {
    id: "ecg-home",
    demo: true,
    name: {
      ru: "ЭКГ-монитор для дома",
      kk: "Үйге арналған ЭКГ-монитор",
      en: "Home ECG monitor",
    },
    categoryId: "cardiology",
    firmId: "biopulse",
    price: 390000,
    description: {
      ru: "Настольный монитор для записи электрокардиограммы дома: цветной экран, кабель отведений с тремя электродами, USB-кабель и жёсткий кейс.",
      kk: "Үйде электрокардиограмма жазуға арналған үстел үсті монитор: түсті экран, үш электродты тарамдар кабелі, USB-кабель және қатты кейс.",
      en: "Tabletop monitor for recording an electrocardiogram at home: colour screen, lead cable with three electrodes, USB cable and a hard case.",
    },
    image: "/products/ecg-home.webp",
  },
  {
    id: "nebulizer",
    demo: true,
    name: {
      ru: "Небулайзер",
      kk: "Небулайзер",
      en: "Nebulizer",
    },
    categoryId: "diagnostics",
    firmId: "neocare",
    price: 21500,
    description: {
      ru: "Прибор для ингаляций в виде аэрозоля.",
      kk: "Аэрозоль түріндегі ингаляцияға арналған құрал.",
      en: "Device for inhalation in aerosol form.",
    },
    image: "/products/nebulizer.webp",
  },
  {
    id: "scale-height-medical",
    demo: true,
    name: {
      ru: "Весы медицинские с ростомером",
      kk: "Бой өлшегіші бар медициналық таразы",
      en: "Medical scale with height rod",
    },
    categoryId: "diagnostics",
    firmId: "neocare",
    price: 78000,
    description: {
      ru: "Напольные весы со стойкой для измерения роста.",
      kk: "Бой өлшеуге арналған тіреуі бар еден таразысы.",
      en: "Floor scale with a column for measuring height.",
    },
    image: "/products/scale-height-medical.webp",
  },
  {
    id: "ophthalmoscope",
    demo: true,
    name: {
      ru: "Офтальмоскоп",
      kk: "Офтальмоскоп",
      en: "Ophthalmoscope",
    },
    categoryId: "ophthalmology",
    firmId: "instant-view",
    price: 96000,
    description: {
      ru: "Инструмент для осмотра глазного дна.",
      kk: "Көз түбін қарауға арналған аспап.",
      en: "Instrument for examining the back of the eye.",
    },
    image: "/products/ophthalmoscope.webp",
  },
  {
    id: "skin-transilluminator-ledx",
    demo: true,
    name: {
      ru: "Светодиодный трансилюминатор кожи LEDX",
      kk: "LEDX жарықдиодты тері трансиллюминаторы",
      en: "LEDX LED skin transilluminator",
    },
    categoryId: "diagnostics",
    firmId: "illumatron",
    price: 134000,
    description: {
      ru: "Трансиллюминатор кожи; позиция демонстрационного каталога.",
      kk: "Тері трансиллюминаторы; демонстрациялық каталогтағы позиция.",
      en: "Skin transilluminator; a demo catalog item.",
    },
    image: "/products/skin-transilluminator-ledx.webp",
  },
  {
    id: "autoclave-benchtop",
    demo: true,
    name: {
      ru: "Автоклав настольный",
      kk: "Үстел үсті автоклавы",
      en: "Benchtop autoclave",
    },
    categoryId: "sterilization",
    firmId: "med-protect",
    price: 1250000,
    description: {
      ru: "Настольный паровой стерилизатор для инструментов.",
      kk: "Аспаптарға арналған үстел үсті бу стерилизаторы.",
      en: "Benchtop steam sterilizer for instruments.",
    },
    image: "/products/autoclave-benchtop.webp",
  },
  {
    id: "hematology-analyzer",
    demo: true,
    name: {
      ru: "Гематологический анализатор",
      kk: "Гематологиялық анализатор",
      en: "Hematology analyzer",
    },
    categoryId: "laboratory",
    firmId: "hemolab",
    price: 3900000,
    description: {
      ru: "Лабораторный прибор для анализа клеток крови.",
      kk: "Қан жасушаларын талдауға арналған зертханалық құрал.",
      en: "Laboratory instrument for analyzing blood cells.",
    },
    image: "/products/hematology-analyzer.webp",
  },
  {
    id: "biochem-analyzer-hemolab-biosemi",
    demo: true,
    name: {
      ru: "Полуавтоматический биохимический анализатор Hemolab BioSemi",
      kk: "Hemolab BioSemi жартылай автоматты биохимиялық анализаторы",
      en: "Hemolab BioSemi semi-automatic biochemistry analyzer",
    },
    categoryId: "laboratory",
    firmId: "hemolab",
    price: 2650000,
    description: {
      ru: "Биохимический анализатор; позиция демонстрационного каталога.",
      kk: "Биохимиялық анализатор; демонстрациялық каталогтағы позиция.",
      en: "Biochemistry analyzer; a demo catalog item.",
    },
    image: null,
  },
  {
    id: "lab-refrigerator",
    demo: true,
    name: {
      ru: "Лабораторный холодильник",
      kk: "Зертханалық тоңазытқыш",
      en: "Laboratory refrigerator",
    },
    categoryId: "laboratory",
    firmId: "hemolab",
    price: 640000,
    description: {
      ru: "Холодильный шкаф для хранения лабораторных материалов.",
      kk: "Зертханалық материалдарды сақтауға арналған тоңазытқыш шкаф.",
      en: "Refrigerated cabinet for storing laboratory materials.",
    },
    image: "/products/lab-refrigerator.webp",
  },
  {
    id: "pipette-variable",
    demo: true,
    name: {
      ru: "Дозатор переменного объёма",
      kk: "Көлемі өзгермелі дозатор",
      en: "Variable-volume pipette",
    },
    categoryId: "laboratory",
    firmId: "hemolab",
    price: 58000,
    description: {
      ru: "Ручная пипетка с настраиваемым объёмом набора.",
      kk: "Алынатын көлемі реттелетін қол пипеткасы.",
      en: "Handheld pipette with an adjustable volume setting.",
    },
    image: "/products/pipette-variable.webp",
  },
  {
    id: "xray-digital",
    demo: true,
    name: {
      ru: "Рентген-аппарат цифровой",
      kk: "Сандық рентген аппараты",
      en: "Digital X-ray system",
    },
    categoryId: "imaging",
    firmId: "energoluch",
    price: 38500000,
    description: {
      ru: "Рентгеновский аппарат с цифровым получением снимков.",
      kk: "Суреттерді сандық түрде алатын рентген аппараты.",
      en: "X-ray system that produces digital images.",
    },
    image: "/products/xray-digital.webp",
  },
  {
    id: "ultrasound-stationary",
    demo: true,
    name: {
      ru: "УЗИ стационарный",
      kk: "Стационарлық УДЗ аппараты",
      en: "Stationary ultrasound scanner",
    },
    categoryId: "imaging",
    firmId: "energoluch",
    price: 14200000,
    description: {
      ru: "Ультразвуковой сканер для кабинета диагностики.",
      kk: "Диагностика кабинетіне арналған ультрадыбыстық сканер.",
      en: "Ultrasound scanner for a diagnostic room.",
    },
    image: "/products/ultrasound-stationary.webp",
  },
  {
    id: "xray-dental",
    demo: true,
    name: {
      ru: "Дентальный рентген",
      kk: "Дентальды рентген аппараты",
      en: "Dental X-ray unit",
    },
    categoryId: "dentistry",
    firmId: "energoluch",
    price: 2900000,
    description: {
      ru: "Рентгеновский аппарат для стоматологического кабинета.",
      kk: "Стоматология кабинетіне арналған рентген аппараты.",
      en: "X-ray unit for a dental office.",
    },
    image: "/products/xray-dental.webp",
  },
  {
    id: "crutches",
    demo: true,
    name: {
      ru: "Костыли",
      kk: "Балдақтар",
      en: "Crutches",
    },
    categoryId: "orthopedics",
    firmId: "orthostable",
    price: 9800,
    description: {
      ru: "Пара костылей с регулировкой по высоте.",
      kk: "Биіктігі реттелетін қос балдақ.",
      en: "A pair of height-adjustable crutches.",
    },
    image: "/products/crutches.webp",
  },
  {
    id: "walker",
    demo: true,
    name: {
      ru: "Ходунки",
      kk: "Жүргіш тірек",
      en: "Walking frame",
    },
    categoryId: "orthopedics",
    firmId: "orthostable",
    price: 21000,
    description: {
      ru: "Опорная рама для передвижения.",
      kk: "Жүріп-тұруға арналған тірек жақтау.",
      en: "Support frame for moving around.",
    },
    image: "/products/walker.webp",
    images: ["/products/walker-2.webp"],
  },
  {
    id: "mattress-antidecubitus",
    demo: true,
    name: {
      ru: "Противопролежневый матрас",
      kk: "Ойылуға қарсы матрас",
      en: "Anti-decubitus mattress",
    },
    categoryId: "patient-care",
    firmId: "orthostable",
    price: 38000,
    description: {
      ru: "Матрас для ухода за лежачими пациентами.",
      kk: "Төсек тартып жатқан науқастарды күтуге арналған матрас.",
      en: "Mattress for the care of bedridden patients.",
    },
    image: "/products/mattress-antidecubitus.webp",
  },
  {
    id: "bed-functional",
    demo: true,
    name: {
      ru: "Кровать функциональная",
      kk: "Функционалдық төсек",
      en: "Adjustable hospital bed",
    },
    categoryId: "patient-care",
    firmId: "orthostable",
    price: 285000,
    description: {
      ru: "Медицинская кровать с регулируемыми секциями.",
      kk: "Бөліктері реттелетін медициналық төсек.",
      en: "Hospital bed with adjustable sections.",
    },
    image: "/products/bed-functional.webp",
  },
  {
    id: "screen-medical",
    demo: true,
    name: {
      ru: "Ширма медицинская",
      kk: "Медициналық қалқа (ширма)",
      en: "Medical privacy screen",
    },
    categoryId: "rehab",
    firmId: "orthostable",
    price: 54000,
    description: {
      ru: "Переносная перегородка для кабинета или палаты.",
      kk: "Кабинетке немесе палатаға арналған жылжымалы қалқа.",
      en: "Movable partition for an exam room or ward.",
    },
    image: "/products/screen-medical.webp",
  },
  {
    id: "kit-ai2",
    demo: true,
    name: {
      ru: "Аптечка индивидуальная АИ-2",
      kk: "АИ-2 жеке дәрі қобдишасы",
      en: "AI-2 individual first aid kit",
    },
    categoryId: "first-aid",
    firmId: "rescuex",
    price: 1800,
    description: {
      ru: "Индивидуальная аптечка; позиция демонстрационного каталога.",
      kk: "Жеке дәрі қобдишасы; демонстрациялық каталогтағы позиция.",
      en: "Individual first aid kit; a demo catalog item.",
    },
    image: "/products/kit-ai2.webp",
  },
  {
    id: "kit-rescuex-trail",
    demo: true,
    name: {
      ru: "Аптечка Rescuex Trail",
      kk: "Rescuex Trail дәрі қобдишасы",
      en: "Rescuex Trail first aid kit",
    },
    categoryId: "first-aid",
    firmId: "rescuex",
    price: 14500,
    description: {
      ru: "Набор первой помощи; позиция демонстрационного каталога.",
      kk: "Алғашқы көмек жиынтығы; демонстрациялық каталогтағы позиция.",
      en: "First aid set; a demo catalog item.",
    },
    image: null,
  },
  {
    id: "kit-rescuex-compact",
    demo: true,
    name: {
      ru: "Аптечка Rescuex Compact",
      kk: "Rescuex Compact дәрі қобдишасы",
      en: "Rescuex Compact first aid kit",
    },
    categoryId: "first-aid",
    firmId: "rescuex",
    price: 9800,
    description: {
      ru: "Набор первой помощи; позиция демонстрационного каталога.",
      kk: "Алғашқы көмек жиынтығы; демонстрациялық каталогтағы позиция.",
      en: "First aid set; a demo catalog item.",
    },
    image: null,
  },
  {
    id: "kit-car",
    demo: true,
    name: {
      ru: "Аптечка автомобильная",
      kk: "Автомобиль дәрі қобдишасы",
      en: "Car first aid kit",
    },
    categoryId: "first-aid",
    firmId: "aquamed",
    price: 3200,
    description: {
      ru: "Набор первой помощи для автомобиля.",
      kk: "Автомобильге арналған алғашқы көмек жиынтығы.",
      en: "First aid set for a car.",
    },
    image: "/products/kit-car.webp",
  },
  {
    id: "kit-rescuex-tactical",
    demo: true,
    name: {
      ru: "Аптечка тактическая индивидуальная Rescuex Tactical (IFAK)",
      kk: "Rescuex Tactical (IFAK) жеке тактикалық дәрі қобдишасы",
      en: "Rescuex Tactical (IFAK) individual tactical first aid kit",
    },
    categoryId: "first-aid",
    firmId: "rescuex",
    price: 22500,
    description: {
      ru: "Индивидуальный набор первой помощи в подсумке.",
      kk: "Қалташаға салынған жеке алғашқы көмек жиынтығы.",
      en: "Individual first aid set in a pouch.",
    },
    image: null,
  },
  {
    id: "tourniquet-esmarch",
    demo: true,
    name: {
      ru: "Жгут Эсмарха",
      kk: "Эсмарх жгуты",
      en: "Esmarch tourniquet",
    },
    categoryId: "first-aid",
    firmId: "rescuex",
    priceApprox: true,
    price: 700,
    description: {
      ru: "Эластичный кровоостанавливающий жгут.",
      kk: "Қан тоқтатуға арналған эластикалық жгут.",
      en: "Elastic tourniquet for stopping bleeding.",
    },
    image: "/products/tourniquet-esmarch.webp",
  },
  {
    id: "tourniquet-tactical",
    demo: true,
    name: {
      ru: "Турникет тактический",
      kk: "Тактикалық турникет",
      en: "Tactical tourniquet",
    },
    categoryId: "first-aid",
    firmId: "rescuex",
    price: 7800,
    description: {
      ru: "Кровоостанавливающий турникет с затяжным воротком.",
      kk: "Бұрап тартатын тетігі бар қан тоқтатқыш турникет.",
      en: "Tourniquet with a windlass for tightening.",
    },
    image: "/products/tourniquet-tactical.webp",
    images: ["/products/tourniquet-tactical-2.webp"],
  },
  {
    id: "hemostat-rescuex-stop",
    demo: true,
    name: {
      ru: "Гемостатик Rescuex Stop",
      kk: "Rescuex Stop гемостатигі",
      en: "Rescuex Stop hemostatic agent",
    },
    categoryId: "first-aid",
    firmId: "rescuex",
    price: 6500,
    description: {
      ru: "Гемостатическое средство; позиция демонстрационного каталога.",
      kk: "Гемостатикалық құрал; демонстрациялық каталогтағы позиция.",
      en: "Hemostatic agent; a demo catalog item.",
    },
    image: null,
  },
  {
    id: "dressing-individual",
    demo: true,
    name: {
      ru: "Перевязочный пакет индивидуальный",
      kk: "Жеке таңу пакеті",
      en: "Individual dressing pack",
    },
    categoryId: "first-aid",
    firmId: "rescuex",
    priceApprox: true,
    price: 450,
    description: {
      ru: "Упакованный перевязочный материал для одного применения.",
      kk: "Бір рет қолдануға арналған қапталған таңу материалы.",
      en: "Packaged dressing for single use.",
    },
    image: "/products/dressing-individual.webp",
  },
  {
    id: "splint-wire",
    demo: true,
    name: {
      ru: "Шина проволочная",
      kk: "Сым шина",
      en: "Wire splint",
    },
    categoryId: "orthopedics",
    firmId: "rescuex",
    priceApprox: true,
    price: 2400,
    description: {
      ru: "Гибкая проволочная шина для фиксации конечности.",
      kk: "Аяқ-қолды бекітуге арналған иілгіш сым шина.",
      en: "Bendable wire splint for immobilizing a limb.",
    },
    image: "/products/splint-wire.webp",
  },
  {
    id: "splint-rescuex-roll",
    demo: true,
    name: {
      ru: "Шина Rescuex Roll",
      kk: "Rescuex Roll шинасы",
      en: "Rescuex Roll splint",
    },
    categoryId: "orthopedics",
    firmId: "rescuex",
    price: 8900,
    description: {
      ru: "Шина; позиция демонстрационного каталога.",
      kk: "Шина; демонстрациялық каталогтағы позиция.",
      en: "Splint; a demo catalog item.",
    },
    image: null,
  },
  {
    id: "blanket-rescue",
    demo: true,
    name: {
      ru: "Термоодеяло спасательное",
      kk: "Құтқару термокөрпесі",
      en: "Rescue thermal blanket",
    },
    categoryId: "first-aid",
    firmId: "rescuex",
    priceApprox: true,
    price: 600,
    description: {
      ru: "Тонкое складное покрывало для сохранения тепла.",
      kk: "Жылуды сақтауға арналған жұқа жиналмалы жамылғы.",
      en: "Thin folding blanket for keeping warm.",
    },
    image: "/products/blanket-rescue.webp",
  },
  {
    id: "defibrillator-portable",
    demo: true,
    name: {
      ru: "Дефибриллятор портативный",
      kk: "Портативті дефибриллятор",
      en: "Portable defibrillator",
    },
    categoryId: "anesthesiology",
    firmId: "rescuex",
    price: 1450000,
    description: {
      ru: "Переносной дефибриллятор для оснащения помещений и бригад.",
      kk: "Үй-жайлар мен бригадаларды жабдықтауға арналған тасымалданатын дефибриллятор.",
      en: "Portable defibrillator for equipping premises and response teams.",
    },
    image: "/products/defibrillator-portable.webp",
  },
  {
    id: "surgical-set-surgsoft",
    demo: true,
    name: {
      ru: "Хирургический набор SurgSoft Set",
      kk: "SurgSoft Set хирургиялық жиынтығы",
      en: "SurgSoft Set surgical set",
    },
    categoryId: "surgery",
    firmId: "surgsoft-ti-tools",
    price: 68000,
    description: {
      ru: "Набор хирургических инструментов; позиция демонстрационного каталога.",
      kk: "Хирургиялық аспаптар жиынтығы; демонстрациялық каталогтағы позиция.",
      en: "Set of surgical instruments; a demo catalog item.",
    },
    image: null,
  },
  {
    id: "surgical-set-field-surgsoft",
    demo: true,
    name: {
      ru: "Полевой хирургический набор SurgSoft Field",
      kk: "SurgSoft Field далалық хирургиялық жиынтығы",
      en: "SurgSoft Field surgical set",
    },
    categoryId: "surgery",
    firmId: "surgsoft-ti-tools",
    price: 54000,
    description: {
      ru: "Набор хирургических инструментов; позиция демонстрационного каталога.",
      kk: "Хирургиялық аспаптар жиынтығы; демонстрациялық каталогтағы позиция.",
      en: "Set of surgical instruments; a demo catalog item.",
    },
    image: null,
  },
  {
    id: "instrument-set-general",
    demo: true,
    name: {
      ru: "Набор медицинских инструментов (общий)",
      kk: "Медициналық аспаптар жиынтығы (жалпы)",
      en: "General medical instrument set",
    },
    categoryId: "surgery",
    firmId: "surgsoft-ti-tools",
    price: 32000,
    description: {
      ru: "Базовые инструменты для медицинского кабинета.",
      kk: "Медициналық кабинетке арналған негізгі аспаптар.",
      en: "Basic instruments for a medical office.",
    },
    image: "/products/instrument-set-general.webp",
  },
  {
    id: "scalpel-disposable",
    demo: true,
    name: {
      ru: "Скальпели одноразовые стерильные",
      kk: "Бір реттік стерильді скальпельдер",
      en: "Disposable sterile scalpels",
    },
    categoryId: "surgery",
    firmId: "surgsoft-ti-tools",
    price: 4200,
    description: {
      ru: "Скальпели в индивидуальной стерильной упаковке. В упаковке 10 шт.",
      kk: "Жеке стерильді қаптамадағы скальпельдер. Қаптамада 10 дана.",
      en: "Scalpels in individual sterile packaging. 10 pcs per pack.",
    },
    image: "/products/scalpel-disposable.webp",
  },
  {
    id: "lamp-surgical",
    demo: true,
    name: {
      ru: "Лампа операционная",
      kk: "Операциялық шам",
      en: "Surgical lamp",
    },
    categoryId: "surgery",
    firmId: "energoluch",
    price: 385000,
    description: {
      ru: "Светильник для освещения операционного поля.",
      kk: "Операция алаңын жарықтандыруға арналған шырақ.",
      en: "Light for illuminating the operating field.",
    },
    image: "/products/lamp-surgical.webp",
  },
  {
    id: "transfusion-set",
    demo: true,
    name: {
      ru: "Набор для переливания крови",
      kk: "Қан құюға арналған жиынтық",
      en: "Blood transfusion set",
    },
    categoryId: "consumables",
    firmId: "hemolab",
    price: 29000,
    description: {
      ru: "Комплект расходных изделий для медицинского персонала.",
      kk: "Медицина қызметкерлеріне арналған шығын бұйымдарының жиынтығы.",
      en: "Set of consumable items for medical personnel.",
    },
    image: "/products/transfusion-set.webp",
  },
  {
    id: "peroxide-3",
    demo: true,
    name: {
      ru: "Перекись водорода 3% (раствор)",
      kk: "Сутегі асқын тотығы 3% (ерітінді)",
      en: "Hydrogen peroxide 3% (solution)",
    },
    categoryId: "sterilization",
    firmId: "aquamed",
    price: 450,
    description: {
      ru: "Раствор перекиси водорода во флаконе.",
      kk: "Құтыдағы сутегі асқын тотығының ерітіндісі.",
      en: "Hydrogen peroxide solution in a bottle.",
    },
    image: "/products/peroxide-3.webp",
  },
  {
    id: "peroxide-concentrate",
    demo: true,
    name: {
      ru: "Перекись водорода (концентрат для разведения)",
      kk: "Сутегі асқын тотығы (сұйылтуға арналған концентрат)",
      en: "Hydrogen peroxide (concentrate for dilution)",
    },
    categoryId: "sterilization",
    firmId: "aquamed",
    price: 17000,
    description: {
      ru: "Концентрированная перекись водорода в закрытой таре.",
      kk: "Жабық ыдыстағы концентрацияланған сутегі асқын тотығы.",
      en: "Concentrated hydrogen peroxide in a sealed container.",
    },
    image: "/products/peroxide-concentrate.webp",
  },
  {
    id: "medication-kit",
    demo: true,
    name: {
      ru: "Набор медикаментов",
      kk: "Дәрі-дәрмектер жиынтығы",
      en: "Medication set",
    },
    categoryId: "solutions",
    firmId: "aquamed",
    price: 8500,
    description: {
      ru: "Набор лекарственных средств; позиция демонстрационного каталога.",
      kk: "Дәрілік заттар жиынтығы; демонстрациялық каталогтағы позиция.",
      en: "Set of medicines; a demo catalog item.",
    },
    image: "/products/medication-kit.webp",
  },
  {
    id: "water-tablets-aquamed-pure",
    demo: true,
    name: {
      ru: "Таблетки для очистки воды Aquamed Pure",
      kk: "Aquamed Pure суды тазартуға арналған таблеткалар",
      en: "Aquamed Pure water purification tablets",
    },
    categoryId: "solutions",
    firmId: "aquamed",
    price: 1500,
    description: {
      ru: "Таблетки для очистки воды; позиция демонстрационного каталога.",
      kk: "Суды тазартуға арналған таблеткалар; демонстрациялық каталогтағы позиция.",
      en: "Water purification tablets; a demo catalog item.",
    },
    image: null,
  },
  {
    id: "saline-bottle",
    demo: true,
    name: {
      ru: "Физраствор (бутылка)",
      kk: "Физиологиялық ерітінді (бөтелке)",
      en: "Saline solution (bottle)",
    },
    categoryId: "solutions",
    firmId: "aquamed",
    price: 600,
    description: {
      ru: "Бутылка с физиологическим раствором.",
      kk: "Физиологиялық ерітінді құйылған бөтелке.",
      en: "Bottle of saline solution.",
    },
    image: "/products/saline-bottle.webp",
    demoOnly: true,
  },
  {
    id: "vitamins-aquamed-vita",
    demo: true,
    name: {
      ru: "Витамины Aquamed Vita (банка)",
      kk: "Aquamed Vita дәрумендері (банка)",
      en: "Aquamed Vita vitamins (jar)",
    },
    categoryId: "solutions",
    firmId: "aquamed",
    price: 2200,
    description: {
      ru: "Банка витаминов Aquamed Vita.",
      kk: "Aquamed Vita дәрумендері банкасы.",
      en: "Jar of Aquamed Vita vitamins.",
    },
    image: null,
    demoOnly: true,
  },
];

/** Все карточки с ценой: исходные 63 и новые из легенд. Карточки «данные уточняются» живут отдельно (pending-products.ts) */
export const products: Product[] = [...baseProducts, ...newProducts, ...pricedProducts];

export function getProduct(id: string): Product | undefined {
  return products.find((p) => p.id === id);
}

export function getCategory(id: CategoryId): Category | undefined {
  return categories.find((c) => c.id === id);
}
