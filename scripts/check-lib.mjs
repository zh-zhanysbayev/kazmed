// Общие помощники проверок данных (0.40+): раннер, корень проекта (можно подменить копией для мутаций), загрузка .ts.
//   node scripts/check-data-0-40.mjs [корень проекта]   — по умолчанию корень рядом со scripts/
import { registerHooks } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[a-z]+$/i.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        // нет такого .ts: пробуем как есть
      }
    }
    return nextResolve(specifier, context);
  },
});

export const ROOT = resolve(process.argv[2] ?? resolve(dirname(fileURLToPath(import.meta.url)), ".."));
export const load = (rel) => import(pathToFileURL(resolve(ROOT, rel)).href);
export const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");
export const exists = (rel) => existsSync(resolve(ROOT, rel));

let passed = 0;
const failures = [];
export function check(name, condition, detail = "") {
  if (condition) passed++;
  else failures.push(detail ? `${name} (${detail})` : name);
}

/** Запуск старого скрипта проверки в корне: код выхода 0 и (необязательно) число «прошло N» не меньше минимума */
export function runOld(script, minPassed) {
  let out = "";
  let code = 0;
  try {
    out = execFileSync(process.execPath, [resolve(ROOT, "scripts", script)], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    code = error.status ?? 1;
    out = String(error.stdout ?? "") + String(error.stderr ?? "");
  }
  check(`${script}: код выхода 0`, code === 0, out.trim().split("\n").slice(-2).join(" / ").slice(0, 200));
  if (minPassed !== undefined) {
    const m = out.match(/прошло (\d+)/);
    check(`${script}: не меньше ${minPassed} проверок`, m !== null && Number(m[1]) >= minPassed, m ? m[1] : "число не найдено");
  }
  return out;
}

export function finish(title) {
  console.log(`${title}: проверок прошло ${passed}, не прошло ${failures.length}`);
  if (failures.length > 0) {
    console.log(`Не прошли:\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
}
