// ДЕМО-ДАННЫЕ: названия, описания и цены ниже вымышлены для учебного проекта
// и не являются реальным прайс-листом. Цены указаны в тенге (KZT), целыми числами.

import type { Localized } from "../i18n/lang";

export type CategoryId =
  | "consumables"
  | "diagnostics"
  | "laboratory"
  | "imaging"
  | "rehab";

export interface Category {
  id: CategoryId;
  name: Localized;
  description: Localized;
}

export interface Product {
  id: string;
  name: Localized;
  categoryId: CategoryId;
  /** Цена в тенге, целое число */
  price: number;
  description: Localized;
  /** Путь к фото или null, пока настоящего фото нет */
  image: string | null;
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
      ru: "Томографы и УЗИ-аппараты для клиник.",
      kk: "Клиникаларға арналған томографтар мен УДЗ аппараттары.",
      en: "CT, MRI and ultrasound scanners for clinics.",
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
];

export const products: Product[] = [
  {
    id: "syringe-5ml",
    name: {
      ru: "Шприц одноразовый 5 мл (100 шт.)",
      kk: "Бір реттік шприц 5 мл (100 дана)",
      en: "Disposable syringe 5 ml (100 pcs)",
    },
    categoryId: "consumables",
    price: 4500,
    description: {
      ru: "Трёхкомпонентные стерильные шприцы с иглой, упаковка 100 штук.",
      kk: "Инесі бар үш компонентті стерильді шприцтер, қаптамада 100 дана.",
      en: "Three-part sterile syringes with needle, pack of 100.",
    },
    image: null,
  },
  {
    id: "gloves-nitrile",
    name: {
      ru: "Перчатки нитриловые смотровые (100 шт.)",
      kk: "Нитрилді қарау қолғаптары (100 дана)",
      en: "Nitrile examination gloves (100 pcs)",
    },
    categoryId: "consumables",
    price: 3800,
    description: {
      ru: "Неопудренные нитриловые перчатки, размеры S–XL.",
      kk: "Ұнтақсыз нитрилді қолғаптар, өлшемдері S–XL.",
      en: "Powder-free nitrile gloves, sizes S–XL.",
    },
    image: null,
  },
  {
    id: "tonometer-auto",
    name: {
      ru: "Тонометр автоматический",
      kk: "Автоматты тонометр",
      en: "Automatic blood pressure monitor",
    },
    categoryId: "diagnostics",
    price: 18900,
    description: {
      ru: "Автоматический измеритель давления с манжетой на плечо и памятью на 60 измерений.",
      kk: "Иыққа тағылатын манжетасы және 60 өлшемге арналған жады бар автоматты қан қысымын өлшегіш.",
      en: "Automatic upper-arm blood pressure monitor (tonometer) with memory for 60 readings.",
    },
    image: null,
  },
  {
    id: "pulse-oximeter",
    name: {
      ru: "Пульсоксиметр портативный",
      kk: "Портативті пульсоксиметр",
      en: "Portable pulse oximeter",
    },
    categoryId: "diagnostics",
    price: 9500,
    description: {
      ru: "Компактный пульсоксиметр для измерения сатурации и пульса.",
      kk: "Сатурация мен пульсті өлшеуге арналған ықшам пульсоксиметр.",
      en: "Compact pulse oximeter for measuring oxygen saturation and pulse.",
    },
    image: null,
  },
  {
    id: "thermometer-ir",
    name: {
      ru: "Термометр инфракрасный бесконтактный",
      kk: "Жанаспайтын инфрақызыл термометр",
      en: "Non-contact infrared thermometer",
    },
    categoryId: "diagnostics",
    price: 7200,
    description: {
      ru: "Бесконтактное измерение температуры за секунду.",
      kk: "Температураны жанаспай бір секундта өлшейді.",
      en: "Contact-free temperature reading in one second.",
    },
    image: null,
  },
  {
    id: "microscope-bio",
    name: {
      ru: "Микроскоп биологический лабораторный",
      kk: "Биологиялық зертханалық микроскоп",
      en: "Biological laboratory microscope",
    },
    categoryId: "laboratory",
    price: 365000,
    description: {
      ru: "Бинокулярный микроскоп с увеличением до 1000x для клинических лабораторий.",
      kk: "Клиникалық зертханаларға арналған, 1000x дейін үлкейтетін бинокулярлы микроскоп.",
      en: "Binocular microscope with up to 1000x magnification for clinical laboratories.",
    },
    image: null,
  },
  {
    id: "centrifuge-lab",
    name: {
      ru: "Центрифуга лабораторная настольная",
      kk: "Үстел үсті зертханалық центрифуга",
      en: "Benchtop laboratory centrifuge",
    },
    categoryId: "laboratory",
    price: 289000,
    description: {
      ru: "Настольная центрифуга до 4000 об/мин, цифровое управление.",
      kk: "Айналу жиілігі 4000 айн/мин дейінгі үстел үсті центрифугасы, сандық басқару.",
      en: "Benchtop centrifuge up to 4000 rpm with digital controls.",
    },
    image: null,
  },
  {
    id: "ultrasound-portable",
    name: {
      ru: "УЗИ-аппарат портативный",
      kk: "Портативті УДЗ аппараты",
      en: "Portable ultrasound scanner",
    },
    categoryId: "imaging",
    price: 4850000,
    description: {
      ru: "Портативный ультразвуковой сканер с конвексным датчиком.",
      kk: "Конвексті датчигі бар портативті ультрадыбыстық сканер.",
      en: "Portable ultrasound scanner with a convex probe.",
    },
    image: null,
  },
  {
    id: "ct-scanner-64",
    name: {
      ru: "Компьютерный томограф 64 среза",
      kk: "64 кесінділі компьютерлік томограф",
      en: "64-slice CT scanner",
    },
    categoryId: "imaging",
    price: 285000000,
    description: {
      ru: "Мультиспиральный КТ для многопрофильных клиник. Монтаж и обучение по запросу.",
      kk: "Көпбейінді клиникаларға арналған мультиспиральді КТ. Монтаждау мен оқыту сұраныс бойынша.",
      en: "Multislice CT for multidisciplinary clinics. Installation and training on request.",
    },
    image: null,
  },
  {
    id: "mri-scanner-15t",
    name: {
      ru: "МР-томограф 1.5 Тл",
      kk: "МР-томограф 1.5 Тл",
      en: "1.5 T MRI scanner",
    },
    categoryId: "imaging",
    price: 520000000,
    description: {
      ru: "Магнитно-резонансный томограф закрытого типа 1.5 Тесла.",
      kk: "1.5 Тесла жабық типті магниттік-резонанстық томограф.",
      en: "Closed-bore 1.5 tesla magnetic resonance scanner.",
    },
    image: null,
  },
  {
    id: "wheelchair-basic",
    name: {
      ru: "Кресло-коляска складная",
      kk: "Жиналмалы кресло-арба",
      en: "Folding wheelchair",
    },
    categoryId: "rehab",
    price: 62000,
    description: {
      ru: "Складная кресло-коляска со стальной рамой и съёмными подножками.",
      kk: "Болат қаңқалы, алынбалы аяқ тіреуіштері бар жиналмалы кресло-арба.",
      en: "Folding wheelchair with a steel frame and removable footrests.",
    },
    image: null,
  },
  {
    id: "exam-couch",
    name: {
      ru: "Кушетка медицинская смотровая",
      kk: "Медициналық қарау кушеткасы",
      en: "Medical examination couch",
    },
    categoryId: "rehab",
    price: 94000,
    description: {
      ru: "Смотровая кушетка с регулируемым подголовником и влагостойким покрытием.",
      kk: "Реттелетін бас тірегі және ылғалға төзімді жабыны бар қарау кушеткасы.",
      en: "Examination couch with an adjustable headrest and moisture-resistant covering.",
    },
    image: null,
  },
];

export function getProduct(id: string): Product | undefined {
  return products.find((p) => p.id === id);
}

export function getCategory(id: CategoryId): Category | undefined {
  return categories.find((c) => c.id === id);
}
