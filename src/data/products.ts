// ДЕМО-ДАННЫЕ: названия, описания и цены ниже вымышлены для учебного проекта
// и не являются реальным прайс-листом. Цены указаны в тенге (KZT), целыми числами.

export type CategoryId =
  | "consumables"
  | "diagnostics"
  | "laboratory"
  | "imaging"
  | "rehab";

export interface Category {
  id: CategoryId;
  name: string;
  description: string;
}

export interface Product {
  id: string;
  name: string;
  categoryId: CategoryId;
  /** Цена в тенге, целое число */
  price: number;
  description: string;
  /** Путь к фото или null, пока настоящего фото нет */
  image: string | null;
}

export const categories: Category[] = [
  {
    id: "consumables",
    name: "Расходные материалы",
    description: "Шприцы, перчатки, бинты и другое для ежедневной работы.",
  },
  {
    id: "diagnostics",
    name: "Диагностика",
    description: "Тонометры, термометры, пульсоксиметры.",
  },
  {
    id: "laboratory",
    name: "Лабораторное оборудование",
    description: "Микроскопы, центрифуги, анализаторы.",
  },
  {
    id: "imaging",
    name: "Визуализация (КТ/МРТ)",
    description: "Томографы и УЗИ-аппараты для клиник.",
  },
  {
    id: "rehab",
    name: "Реабилитация и мебель",
    description: "Кресла-коляски, кушетки, медицинская мебель.",
  },
];

export const products: Product[] = [
  {
    id: "syringe-5ml",
    name: "Шприц одноразовый 5 мл (100 шт.)",
    categoryId: "consumables",
    price: 4500,
    description: "Трёхкомпонентные стерильные шприцы с иглой, упаковка 100 штук.",
    image: null,
  },
  {
    id: "gloves-nitrile",
    name: "Перчатки нитриловые смотровые (100 шт.)",
    categoryId: "consumables",
    price: 3800,
    description: "Неопудренные нитриловые перчатки, размеры S–XL.",
    image: null,
  },
  {
    id: "tonometer-auto",
    name: "Тонометр автоматический",
    categoryId: "diagnostics",
    price: 18900,
    description: "Автоматический измеритель давления с манжетой на плечо и памятью на 60 измерений.",
    image: null,
  },
  {
    id: "pulse-oximeter",
    name: "Пульсоксиметр портативный",
    categoryId: "diagnostics",
    price: 9500,
    description: "Компактный пульсоксиметр для измерения сатурации и пульса.",
    image: null,
  },
  {
    id: "thermometer-ir",
    name: "Термометр инфракрасный бесконтактный",
    categoryId: "diagnostics",
    price: 7200,
    description: "Бесконтактное измерение температуры за секунду.",
    image: null,
  },
  {
    id: "microscope-bio",
    name: "Микроскоп биологический лабораторный",
    categoryId: "laboratory",
    price: 365000,
    description: "Бинокулярный микроскоп с увеличением до 1000x для клинических лабораторий.",
    image: null,
  },
  {
    id: "centrifuge-lab",
    name: "Центрифуга лабораторная настольная",
    categoryId: "laboratory",
    price: 289000,
    description: "Настольная центрифуга до 4000 об/мин, цифровое управление.",
    image: null,
  },
  {
    id: "ultrasound-portable",
    name: "УЗИ-аппарат портативный",
    categoryId: "imaging",
    price: 4850000,
    description: "Портативный ультразвуковой сканер с конвексным датчиком.",
    image: null,
  },
  {
    id: "ct-scanner-64",
    name: "Компьютерный томограф 64 среза",
    categoryId: "imaging",
    price: 285000000,
    description: "Мультиспиральный КТ для многопрофильных клиник. Монтаж и обучение по запросу.",
    image: null,
  },
  {
    id: "mri-scanner-15t",
    name: "МР-томограф 1.5 Тл",
    categoryId: "imaging",
    price: 520000000,
    description: "Магнитно-резонансный томограф закрытого типа 1.5 Тесла.",
    image: null,
  },
  {
    id: "wheelchair-basic",
    name: "Кресло-коляска складная",
    categoryId: "rehab",
    price: 62000,
    description: "Складная кресло-коляска со стальной рамой и съёмными подножками.",
    image: null,
  },
  {
    id: "exam-couch",
    name: "Кушетка медицинская смотровая",
    categoryId: "rehab",
    price: 94000,
    description: "Смотровая кушетка с регулируемым подголовником и влагостойким покрытием.",
    image: null,
  },
];

export function getProduct(id: string): Product | undefined {
  return products.find((p) => p.id === id);
}

export function getCategory(id: CategoryId): Category | undefined {
  return categories.find((c) => c.id === id);
}
