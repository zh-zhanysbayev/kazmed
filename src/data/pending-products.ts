// ДЕМО-ДАННЫЕ (проход 0.41): карточки «данные уточняются» (решение автора 30.12.2026). Источник: catalog_expanded_2026-12-30.md,
// строки «план v2» и «пробел». Здесь только id, название, категория и пометка ★/○. Цены, единицы, упаковки, коробки, минимумы,
// правила отпуска и фирмы НЕ заполнены и не придумываются: автор и tester добавят их отдельным проходом, после чего карточка
// переносится в products-new.ts (или products.ts) без поля pending. Пока отпуск не заблокирован (отложено в final_stage_test).
// Категории (из 8 существующих) назначены временно по таблице прохода 0.41, решает автор. Названия на kk и en написаны ИИ.

import type { CategoryId } from "./products";
import type { Localized } from "../i18n/lang";

export interface PendingProduct {
  id: string;
  name: Localized;
  categoryId: CategoryId;
  /** Данные уточняются: нет цены, единицы, упаковки и правила отпуска */
  pending: true;
  description: Localized;
  /** ★ необходимое, ○ желательное (пометка из расширенного каталога) или null */
  priority: "★" | "○" | null;
  /** Фото пока нет */
  image: null;
}

const PENDING_DESCRIPTION: Localized = {
  ru: "Цена и условия уточняются. Данные карточки появятся позже.",
  kk: "Баға мен шарттар нақтылануда. Карточка деректері кейінірек пайда болады.",
  en: "Price and terms are being confirmed. The card data will be added later.",
};

export const pendingProducts: PendingProduct[] = [
  { id: "iv-set", name: { ru: "Системы для внутривенных инфузий (ИВ-системы)", kk: "Көктамырға инфузияға арналған жүйелер", en: "IV infusion sets" }, categoryId: "surgery", pending: true, priority: "★", image: null, description: PENDING_DESCRIPTION },
  { id: "iv-catheter", name: { ru: "Катетеры внутривенные периферические", kk: "Шеткі көктамыр катетерлері", en: "Peripheral IV catheters" }, categoryId: "surgery", pending: true, priority: "★", image: null, description: PENDING_DESCRIPTION },
  { id: "scalpel-blades", name: { ru: "Лезвия для скальпелей", kk: "Скальпель жүздері", en: "Scalpel blades" }, categoryId: "surgery", pending: true, priority: "★", image: null, description: PENDING_DESCRIPTION },
  { id: "lamp-handle-covers", name: { ru: "Стерильные чехлы на ручки операционной лампы", kk: "Операциялық шам тұтқаларына арналған стерильді қаптар", en: "Sterile covers for operating lamp handles" }, categoryId: "surgery", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "instrument-forceps", name: { ru: "Пинцеты (отдельные инструменты)", kk: "Пинцеттер (жеке аспаптар)", en: "Forceps (individual instruments)" }, categoryId: "surgery", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "instrument-scissors", name: { ru: "Ножницы хирургические", kk: "Хирургиялық қайшылар", en: "Surgical scissors" }, categoryId: "surgery", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "instrument-clamps", name: { ru: "Зажимы хирургические", kk: "Хирургиялық қысқыштар", en: "Surgical clamps" }, categoryId: "surgery", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "sterilization-box", name: { ru: "Бикс стерилизационный", kk: "Зарарсыздандыру биксі", en: "Sterilization box" }, categoryId: "laboratory", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "instrument-detergent", name: { ru: "Моющее средство для инструментов, ёмкость", kk: "Аспаптарға арналған жуу құралы, ыдыс", en: "Instrument detergent, container" }, categoryId: "laboratory", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "tonometer-wrist", name: { ru: "Тонометр на запястье", kk: "Білекке тағылатын тонометр", en: "Wrist blood pressure monitor" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "tonometer-mechanical", name: { ru: "Тонометр механический", kk: "Механикалық тонометр", en: "Mechanical blood pressure monitor" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "ecg-3ch", name: { ru: "ЭКГ 3-канальный", kk: "3 арналы ЭКГ", en: "3-channel ECG" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "ecg-12ch", name: { ru: "ЭКГ 12-канальный", kk: "12 арналы ЭКГ", en: "12-channel ECG" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "holter-monitor", name: { ru: "Холтеровский монитор", kk: "Холтер мониторы", en: "Holter monitor" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "crutches-elbow", name: { ru: "Костыли локтевые", kk: "Шынтақ балдақтары", en: "Forearm crutches" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "walker-wheeled", name: { ru: "Ходунки на колёсах", kk: "Дөңгелекті жүргіздіргіштер", en: "Wheeled walker" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "otoscope", name: { ru: "Отоскоп", kk: "Отоскоп", en: "Otoscope" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "head-mirror", name: { ru: "Налобный рефлектор", kk: "Маңдай рефлекторы", en: "Head mirror" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "ear-irrigation-set", name: { ru: "Набор для промывания уха", kk: "Құлақты шаюға арналған жиынтық", en: "Ear irrigation set" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "dental-handpiece-turbine", name: { ru: "Наконечник турбинный", kk: "Турбиналық ұштық", en: "Turbine handpiece" }, categoryId: "surgery", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "dental-mirror-probe-set", name: { ru: "Набор зеркал и зондов", kk: "Айналар мен зонд жиынтығы", en: "Dental mirror and probe set" }, categoryId: "surgery", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "dental-filling-material", name: { ru: "Пломбировочный материал", kk: "Пломбалау материалы", en: "Dental filling material" }, categoryId: "surgery", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "baby-scale", name: { ru: "Весы детские", kk: "Балалар таразысы", en: "Baby scale" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "baby-height-meter", name: { ru: "Ростомер детский", kk: "Балалар бойөлшегіші", en: "Infant length board" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "pulse-oximeter-pediatric", name: { ru: "Пульсоксиметр детский", kk: "Балалар пульсоксиметрі", en: "Pediatric pulse oximeter" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "nebulizer-pediatric", name: { ru: "Небулайзер детский", kk: "Балалар небулайзері", en: "Pediatric nebulizer" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "surgical-suit", name: { ru: "Костюм хирургический", kk: "Хирургиялық костюм", en: "Surgical suit" }, categoryId: "consumables", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "gown-disposable", name: { ru: "Халат одноразовый", kk: "Бір реттік халат", en: "Disposable gown" }, categoryId: "consumables", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "cap-disposable", name: { ru: "Шапочка одноразовая", kk: "Бір реттік бөрік", en: "Disposable cap" }, categoryId: "consumables", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "goggles-protective", name: { ru: "Защитные очки", kk: "Қорғаныс көзілдірігі", en: "Protective goggles" }, categoryId: "consumables", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "face-shield", name: { ru: "Защитный щиток", kk: "Қорғаныс қалқаны", en: "Face shield" }, categoryId: "consumables", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "coverall-protective", name: { ru: "Комбинезон защитный", kk: "Қорғаныс комбинезоны", en: "Protective coverall" }, categoryId: "consumables", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "bandage-scissors", name: { ru: "Ножницы бинтовые", kk: "Бинт қайшылары", en: "Bandage scissors" }, categoryId: "consumables", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "bandage-clips", name: { ru: "Клипсы-застёжки для бинтов", kk: "Бинтке арналған қысқыштар", en: "Bandage clips" }, categoryId: "consumables", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "tape-fixing-roll", name: { ru: "Лейкопластырь фиксирующий (рулон)", kk: "Бекітуші лейкопластырь (орам)", en: "Fixing adhesive tape (roll)" }, categoryId: "consumables", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "absorbent-pads", name: { ru: "Пелёнки впитывающие", kk: "Сіңіргіш жаялықтар", en: "Absorbent pads" }, categoryId: "consumables", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "bedpan", name: { ru: "Судно", kk: "Төсек құты", en: "Bedpan" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "rubber-ring", name: { ru: "Подкладной круг", kk: "Төсеніш шеңбер", en: "Rubber ring cushion" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "mattress-cellular", name: { ru: "Матрас противопролежневый ячеистый", kk: "Жатыр жараға қарсы ұялы матрас", en: "Cellular anti-decubitus mattress" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "mattress-air-compressor", name: { ru: "Матрас противопролежневый воздушный с компрессором", kk: "Компрессорлы жатыр жараға қарсы ауа матрасы", en: "Air anti-decubitus mattress with compressor" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "mattress-cover", name: { ru: "Чехлы для матраса", kk: "Матрасқа арналған қаптар", en: "Mattress covers" }, categoryId: "rehab", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "wheelchair-cushion", name: { ru: "Подушка на кресло-коляску", kk: "Кресло-арбаға арналған жастық", en: "Wheelchair cushion" }, categoryId: "rehab", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "bed-rails", name: { ru: "Поручни и штанги для кровати", kk: "Төсекке арналған тұтқалар мен таяныштар", en: "Bed rails and grab bars" }, categoryId: "rehab", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "urine-bag", name: { ru: "Мочеприёмник", kk: "Несеп жинағыш", en: "Urine collection bag" }, categoryId: "consumables", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "foley-catheter", name: { ru: "Катетер Фолея", kk: "Фолей катетері", en: "Foley catheter" }, categoryId: "consumables", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "ambu-bag", name: { ru: "Мешок Амбу", kk: "Амбу қапшығы", en: "Ambu bag (bag-valve mask)" }, categoryId: "first-aid", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "laryngoscope", name: { ru: "Ларингоскоп", kk: "Ларингоскоп", en: "Laryngoscope" }, categoryId: "surgery", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "ett-tubes", name: { ru: "Интубационные трубки", kk: "Интубациялық түтіктер", en: "Endotracheal tubes" }, categoryId: "surgery", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "patient-monitor", name: { ru: "Пульсоксиметр-монитор с экраном для постели", kk: "Төсекке арналған экранды пульсоксиметр-монитор", en: "Bedside pulse oximeter monitor with screen" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "defib-trainer", name: { ru: "Дефибриллятор учебный", kk: "Оқу дефибрилляторы", en: "Training defibrillator" }, categoryId: "first-aid", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "defib-gel", name: { ru: "Гель для дефибриллятора", kk: "Дефибрилляторға арналған гель", en: "Defibrillator gel" }, categoryId: "first-aid", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "defib-pads-pediatric", name: { ru: "Электроды для дефибриллятора детские", kk: "Дефибрилляторға арналған балалар электродтары", en: "Pediatric defibrillator pads" }, categoryId: "first-aid", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "syringe-animal", name: { ru: "Шприц большого объёма для животных (200 / 300 мл)", kk: "Жануарларға арналған үлкен көлемді шприц (200 / 300 мл)", en: "Large-volume syringe for animals (200 / 300 ml)" }, categoryId: "consumables", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "us-cardiac", name: { ru: "УЗИ кардиологический (премиум)", kk: "Кардиологиялық УДЗ (премиум)", en: "Cardiac ultrasound (premium)" }, categoryId: "imaging", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "xray-mobile", name: { ru: "Рентген мобильный палатный", kk: "Палатаға арналған жылжымалы рентген", en: "Mobile bedside X-ray" }, categoryId: "imaging", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "us-probe-cover", name: { ru: "Чехлы для датчиков УЗИ", kk: "УДЗ датчиктеріне арналған қаптар", en: "Ultrasound probe covers" }, categoryId: "imaging", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "xray-lead-screen", name: { ru: "Рентгенозащитная ширма", kk: "Рентгеннен қорғайтын ширма", en: "X-ray lead screen" }, categoryId: "imaging", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "xray-lead-glasses", name: { ru: "Очки рентгенозащитные", kk: "Рентгеннен қорғайтын көзілдірік", en: "X-ray protective glasses" }, categoryId: "imaging", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "thyroid-collar", name: { ru: "Воротник на щитовидную железу", kk: "Қалқанша безге арналған жағалық", en: "Thyroid collar" }, categoryId: "imaging", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "microscope-binocular", name: { ru: "Микроскоп бинокулярный", kk: "Бинокулярлы микроскоп", en: "Binocular microscope" }, categoryId: "laboratory", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "microscope-trinocular", name: { ru: "Микроскоп тринокулярный", kk: "Тринокулярлы микроскоп", en: "Trinocular microscope" }, categoryId: "laboratory", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "microscope-lamp", name: { ru: "Запасная лампа для микроскопа", kk: "Микроскопқа арналған қосалқы шам", en: "Spare microscope lamp" }, categoryId: "laboratory", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "centrifuge-12", name: { ru: "Центрифуга на 12 пробирок", kk: "12 пробиркаға арналған центрифуга", en: "Centrifuge for 12 tubes" }, categoryId: "laboratory", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "centrifuge-24", name: { ru: "Центрифуга на 24 пробирки", kk: "24 пробиркаға арналған центрифуга", en: "Centrifuge for 24 tubes" }, categoryId: "laboratory", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "centrifuge-rotors", name: { ru: "Роторы и адаптеры к центрифуге", kk: "Центрифугаға арналған роторлар мен адаптерлер", en: "Centrifuge rotors and adapters" }, categoryId: "laboratory", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "coagulometer", name: { ru: "Коагулометр", kk: "Коагулометр", en: "Coagulometer" }, categoryId: "laboratory", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "urine-analyzer", name: { ru: "Анализатор мочи", kk: "Зәр анализаторы", en: "Urine analyzer" }, categoryId: "laboratory", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "lab-temp-logger", name: { ru: "Логгер температуры", kk: "Температура логгері", en: "Temperature logger" }, categoryId: "laboratory", pending: true, priority: "○", image: null, description: PENDING_DESCRIPTION },
  { id: "wheelchair-electric", name: { ru: "Кресло-коляска с электроприводом", kk: "Электр жетекті кресло-арба", en: "Electric wheelchair" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "wheelchair-commode", name: { ru: "Кресло-коляска туалетная", kk: "Дәретханалық кресло-арба", en: "Commode wheelchair" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "bed-2section", name: { ru: "Кровать 2-секционная", kk: "2 секциялы кереует", en: "2-section bed" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "bed-3section", name: { ru: "Кровать 3-секционная", kk: "3 секциялы кереует", en: "3-section bed" }, categoryId: "rehab", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "kit-office", name: { ru: "Аптечка для офиса", kk: "Кеңсеге арналған дәрі қобдишасы", en: "Office first aid kit" }, categoryId: "first-aid", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "kit-school", name: { ru: "Аптечка для школы", kk: "Мектепке арналған дәрі қобдишасы", en: "School first aid kit" }, categoryId: "first-aid", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "glucometer-2", name: { ru: "Глюкометр (вторая модель)", kk: "Глюкометр (екінші модель)", en: "Glucometer (second model)" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
  { id: "thermometer-contact", name: { ru: "Термометр электронный контактный", kk: "Электрондық жанасатын термометр", en: "Electronic contact thermometer" }, categoryId: "diagnostics", pending: true, priority: null, image: null, description: PENDING_DESCRIPTION },
];

export function getPending(id: string): PendingProduct | undefined {
  return pendingProducts.find((p) => p.id === id);
}
