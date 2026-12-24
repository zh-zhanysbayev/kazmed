/**
 * Транслитерация запроса для запасного поиска товаров (проход S1, 0.29).
 * Только таблицы и перебор: без внешних сервисов, детерминированно. Запрос приходит уже после `normalize`
 * (нижний регистр, «ё» → «е», без пробелов по краям); результат — другие написания того же запроса в другом алфавите:
 * кириллица → латиница («салева» → «salewa») и латиница → кириллица («tonometr» → «тонометр»).
 * Казахские буквы учтены в обе стороны (ә ғ қ ң ө ұ ү һ і; латиница 2021: ä ğ ñ ö ū ü ı ş ç).
 */

/** Кириллица → латиница: первое написание основное, остальные — частые варианты («с» → «c», «х» → «x», «к» → «q») */
const CYR_TO_LAT: Record<string, string[]> = {
  а: ["a"], б: ["b"], в: ["v", "w"], г: ["g"], д: ["d"], е: ["e", "ye"], ё: ["yo", "e"], ж: ["zh", "j"], з: ["z"],
  и: ["i", "y"], й: ["y", "i", "j"], к: ["k", "c", "q"], л: ["l"], м: ["m"], н: ["n"], о: ["o"], п: ["p"], р: ["r"],
  с: ["s", "c"], т: ["t"], у: ["u"], ф: ["f"], х: ["h", "kh", "x"], ц: ["ts", "c"], ч: ["ch"], ш: ["sh"],
  щ: ["sch", "shch"], ъ: [""], ы: ["y", "i"], ь: [""], э: ["e"], ю: ["yu", "iu", "u"], я: ["ya", "ia", "a"],
  ә: ["a"], ғ: ["g", "gh"], қ: ["k", "q"], ң: ["n", "ng"], ө: ["o"], ұ: ["u"], ү: ["u"], һ: ["h"], і: ["i"],
};

/** Латиница → кириллица: сначала сочетания (самое длинное первым), затем одиночные буквы */
const LAT_DIGRAPHS: [string, string[]][] = [
  ["shch", ["щ"]], ["sch", ["щ", "ш"]], ["sh", ["ш"]], ["ch", ["ч"]], ["zh", ["ж"]], ["kh", ["х"]], ["ts", ["ц"]],
  ["yu", ["ю"]], ["ya", ["я"]], ["yo", ["ё", "е"]], ["ye", ["е"]], ["ju", ["ю"]], ["ja", ["я"]], ["ph", ["ф"]], ["ck", ["к"]],
];
const LAT_TO_CYR: Record<string, string[]> = {
  a: ["а"], b: ["б"], c: ["к", "ц", "с"], d: ["д"], e: ["е", "э"], f: ["ф"], g: ["г"], h: ["х"], i: ["и", "й", "ы"],
  j: ["ж", "й"], k: ["к"], l: ["л"], m: ["м"], n: ["н"], o: ["о"], p: ["п"], q: ["к"], r: ["р"], s: ["с", "з"], t: ["т"],
  u: ["у", "ю"], v: ["в"], w: ["в", "у"], x: ["кс", "х"], y: ["ы", "й", "и"], z: ["з", "ц"],
  ä: ["а"], ə: ["а"], ğ: ["г"], ñ: ["н"], ö: ["о"], ū: ["у"], ü: ["у"], ı: ["ы", "и"], ş: ["ш"], ç: ["ч"],
};

/** Не больше вариантов на одно направление: перебор от наименее отличающихся от основного написания */
const MAX_VARIANTS = 60;
/** Запрос короче не транслитерируется: короткие обрывки в другом алфавите случайно совпадают с частями названий */
export const MIN_TRANSLIT_LENGTH = 3;

const hasCyrillic = (text: string) => /[а-яёәғқңөұүһі]/.test(text);
const hasLatin = (text: string) => /[a-zäəğñöūüışç]/.test(text);

/** Разбор строки на звенья: у каждого список написаний (первое — основное); знаки, цифры и пробелы остаются как есть */
function chunks(text: string, direction: "cyr" | "lat"): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < text.length; ) {
    if (direction === "cyr") {
      const options = CYR_TO_LAT[text[i]];
      out.push(options ?? [text[i]]);
      i += 1;
      continue;
    }
    const pair = LAT_DIGRAPHS.find(([latin]) => text.startsWith(latin, i));
    if (pair) {
      out.push(pair[1]);
      i += pair[0].length;
      continue;
    }
    out.push(LAT_TO_CYR[text[i]] ?? [text[i]]);
    i += 1;
  }
  return out;
}

/** Все написания по возрастанию числа отступлений от основного, не больше MAX_VARIANTS */
function variants(parts: string[][]): string[] {
  const seen = new Set<string>();
  const results: string[] = [];
  const positions = parts.map((options, index) => (options.length > 1 ? index : -1)).filter((index) => index >= 0);
  const build = (choice: Map<number, number>) => parts.map((options, index) => options[choice.get(index) ?? 0]).join("");
  const add = (choice: Map<number, number>) => {
    const text = build(choice);
    if (!seen.has(text) && results.length < MAX_VARIANTS) {
      seen.add(text);
      results.push(text);
    }
  };
  add(new Map());
  // k отступлений от основного написания: по возрастанию k, внутри k — слева направо
  const walk = (start: number, chosen: Map<number, number>, left: number) => {
    if (results.length >= MAX_VARIANTS) return;
    if (left === 0) {
      add(chosen);
      return;
    }
    for (let p = start; p < positions.length; p++) {
      const index = positions[p];
      for (let option = 1; option < parts[index].length; option++) {
        chosen.set(index, option);
        walk(p + 1, chosen, left - 1);
        chosen.delete(index);
      }
    }
  };
  for (let deviations = 1; deviations <= Math.min(3, positions.length); deviations++) walk(0, new Map(), deviations);
  return results;
}

/**
 * Написания запроса в другом алфавите (без самого запроса), от наиболее вероятного. Кириллица в запросе → латиница,
 * латиница → кириллица (в смешанном запросе оба направления). Пусто, если запрос короче MIN_TRANSLIT_LENGTH.
 */
export function transliterations(needle: string): string[] {
  if (needle.replace(/\s+/g, "").length < MIN_TRANSLIT_LENGTH) return [];
  const out: string[] = [];
  const push = (list: string[]) => {
    for (const text of list) if (text !== needle && text.replace(/\s+/g, "").length >= MIN_TRANSLIT_LENGTH && !out.includes(text)) out.push(text);
  };
  if (hasCyrillic(needle)) push(variants(chunks(needle, "cyr")));
  if (hasLatin(needle)) push(variants(chunks(needle, "lat")));
  return out;
}
