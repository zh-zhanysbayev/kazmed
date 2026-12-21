/**
 * Разбор того, что присылает модель: аргументы вызова (в том числе несколько объектов, склеенных в одну
 * строку) и служебная разметка вызова в тексте ответа.
 */

export type ArgsKind = "object" | "json-string" | "json-split" | "markup" | "invalid";

export interface ParsedArgs {
  value: unknown;
  kind: ArgsKind;
}

/** Служебная разметка вызова функции, которую модель иногда присылает вместо ответа */
export const TOOL_MARKUP = /<\|tool_call|tool_call\|?>|<\|"\|>|\bcall:\s*\w+\s*\{/;

/**
 * Метки каналов модели, которые попадают в текст ответа. Блок «<|channel>…<channel|>» с черновиком убирается
 * целиком; одиночная метка убирается вместе с названием канала ([], thought или слово на отдельной строке).
 * Если после этого ничего не осталось, ответ считается пустым.
 */
export function stripChannelMarkup(content: string): string {
  return content
    .replace(/<\|channel>[\s\S]*?<channel\|>/g, "")
    .replace(/<\|channel>(?:[ \t]*(?:\[\]|thought\b|[A-Za-z_]*[ \t]*\r?\n))?/g, "")
    .replace(/<channel\|>/g, "");
}

/** Кавычка строки внутри разметки */
const MARKUP_QUOTE = '<|"|>';

const isObject = (value: unknown) => typeof value === "object" && value !== null && !Array.isArray(value);

/** "{...}{...}" -> несколько объектов; null, если это не цепочка из двух и более целых объектов */
function splitObjects(text: string): unknown[] | null {
  const objects: unknown[] = [];
  let depth = 0;
  let start = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (inString) {
      if (char === "\\") i++;
      else if (char === '"') inString = false;
    } else if (depth === 0) {
      if (char === "{") {
        start = i;
        depth = 1;
      } else if (char.trim() !== "") return null;
    } else if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) {
      try {
        objects.push(JSON.parse(text.slice(start, i + 1)));
      } catch {
        return null;
      }
    }
  }
  return depth === 0 && objects.length > 1 ? objects : null;
}

/**
 * Аргументы вызова должны быть JSON-объектом: готовым или в виде строки. Модель склеивает в одну строку
 * аргументы нескольких вызовов: такая строка даёт несколько результатов. Для invalid value — то, что прислала модель.
 */
export function parseArguments(raw: unknown): ParsedArgs[] {
  if (isObject(raw)) return [{ value: raw, kind: "object" }];
  if (typeof raw === "string") {
    try {
      const value: unknown = JSON.parse(raw);
      if (isObject(value)) return [{ value, kind: "json-string" }];
    } catch {
      const objects = splitObjects(raw);
      if (objects) return objects.map((value) => ({ value, kind: "json-split" }));
      // иначе это оборванный или пустой JSON
    }
  }
  return [{ value: raw ?? null, kind: "invalid" }];
}

interface Read {
  value: unknown;
  /** Позиция сразу после значения */
  end: number;
}

function skipSpaces(text: string, pos: number): number {
  while (pos < text.length && text[pos]!.trim() === "") pos++;
  return pos;
}

/** Значение из разметки: строка в <|"|> или в обычных кавычках, объект, список, число, true/false/null */
function readValue(text: string, from: number): Read | null {
  const pos = skipSpaces(text, from);
  if (text.startsWith(MARKUP_QUOTE, pos)) {
    const start = pos + MARKUP_QUOTE.length;
    const close = text.indexOf(MARKUP_QUOTE, start);
    return close < 0 ? null : { value: text.slice(start, close), end: close + MARKUP_QUOTE.length };
  }

  const first = text[pos];
  if (first === "{" || first === "[") return readGroup(text, pos);

  let end = pos;
  if (first === '"') {
    for (end = pos + 1; end < text.length && text[end] !== '"'; end++) if (text[end] === "\\") end++;
    end++;
  } else {
    while (end < text.length && !",}]".includes(text[end]!)) end++;
  }
  try {
    return { value: JSON.parse(text.slice(pos, end)), end };
  } catch {
    return null;
  }
}

/** Объект или список, начинающийся в позиции open */
function readGroup(text: string, open: number): Read | null {
  const isList = text[open] === "[";
  const close = isList ? "]" : "}";
  const items: unknown[] = [];
  const entries: [string, unknown][] = [];
  let pos = skipSpaces(text, open + 1);

  while (text[pos] !== close) {
    let key = "";
    if (!isList) {
      const bare = /^[A-Za-z_]\w*/.exec(text.slice(pos));
      if (bare) {
        key = bare[0];
        pos += key.length;
      } else {
        const quoted = readValue(text, pos);
        if (!quoted || typeof quoted.value !== "string") return null;
        key = quoted.value;
        pos = quoted.end;
      }
      pos = skipSpaces(text, pos);
      if (text[pos] !== ":") return null;
      pos++;
    }

    const read = readValue(text, pos);
    if (!read) return null;
    if (isList) items.push(read.value);
    else entries.push([key, read.value]);

    pos = skipSpaces(text, read.end);
    if (text[pos] === ",") pos = skipSpaces(text, pos + 1);
    else if (text[pos] !== close) return null;
  }

  return { value: isList ? items : Object.fromEntries(entries), end: pos + 1 };
}

/**
 * Вызовы вида `call:имя{ключ:<|"|>значение<|"|>}` из текста ответа.
 * null, если вызовов нет или хотя бы один из них не разбирается целиком.
 */
export function parseMarkupCalls(content: string): { name: string; value: unknown }[] | null {
  const calls: { name: string; value: unknown }[] = [];
  let pos = 0;
  for (;;) {
    const at = content.indexOf("call:", pos);
    if (at < 0) break;
    const head = /^call:\s*(\w+)\s*(?=\{)/.exec(content.slice(at));
    if (!head) {
      pos = at + "call:".length;
      continue;
    }
    const args = readGroup(content, at + head[0].length);
    if (!args) return null;
    calls.push({ name: head[1]!, value: args.value });
    pos = args.end;
  }
  return calls.length > 0 ? calls : null;
}
