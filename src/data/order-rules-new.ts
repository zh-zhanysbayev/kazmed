// ДЕМО-ДАННЫЕ (проход 0.41): правила отпуска новых карточек (products-new.ts). Те же поля, что у ORDER_RULES в order-rules.ts.
// Товары с «поштучно, от 1» записи не имеют (оборудование: ведёт себя как раньше). Подмешивается в ORDER_RULES и DISPLAY_ONLY.

import type { OrderRule, Packaging, SaleUnit } from "./order-rules";

export const NEW_ORDER_RULES: Record<string, OrderRule> = {
  "gauze-wipes-sterile": { unit: "pack", priceBasis: 1, minQty: 100, step: 100, inPack: { qty: 10, unit: "pcs" }, inBox: { qty: 100, unit: "pack" } },
  "needle-container-kcb": { unit: "pcs", priceBasis: 1, minQty: 20, step: 20, inBox: { qty: 20, unit: "pcs" } },
  "plaster-bactericidal": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 100, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "cotton-wool-medical": { unit: "pcs", priceBasis: 1, minQty: 50, step: 50, inBox: { qty: 50, unit: "pcs" } },
  "respirator-ffp2": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 20, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "shoe-covers": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 100, unit: "pair" }, inBox: { qty: 10, unit: "pack" } },
  "glucometer-strips": { unit: "pack", priceBasis: 1, minQty: 20, step: 20, inPack: { qty: 50, unit: "pcs" }, inBox: { qty: 20, unit: "pack" } },
  "lancets": { unit: "pack", priceBasis: 1, minQty: 20, step: 20, inPack: { qty: 100, unit: "pcs" }, inBox: { qty: 20, unit: "pack" } },
  "glucometer-control": { unit: "bottle", priceBasis: 1, minQty: 24, step: 24, inBox: { qty: 24, unit: "bottle" } },
  "ecg-electrodes": { unit: "pack", priceBasis: 1, minQty: 20, step: 20, inPack: { qty: 50, unit: "pcs" }, inBox: { qty: 20, unit: "pack" } },
  "ecg-gel": { unit: "bottle", priceBasis: 1, minQty: 24, step: 24, inBox: { qty: 24, unit: "bottle" } },
  "ecg-paper": { unit: "roll", priceBasis: 1, minQty: 50, step: 50, inBox: { qty: 50, unit: "roll" } },
  "ophthalmoscope-kit": { unit: "set", priceBasis: 1, minQty: 1, step: 1 },
  "pipette-tips": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 1000, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "vacuum-tubes-edta": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 100, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "vacuum-tubes-gel": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 100, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "hematology-reagents": { unit: "set", priceBasis: 1, minQty: 1, step: 1 },
  "hematology-wash": { unit: "canister", priceBasis: 1, minQty: 1, step: 1, inBox: { qty: 4, unit: "canister" } },
  "biochem-reagents": { unit: "set", priceBasis: 1, minQty: 1, step: 1 },
  "biochem-cuvettes": { unit: "pack", priceBasis: 1, minQty: 1, step: 1, inPack: { qty: 500, unit: "pcs" } },
  "lab-control-calibrators": { unit: "set", priceBasis: 1, minQty: 1, step: 1 },
  "sterilization-indicators": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 250, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "distilled-water": { unit: "canister", priceBasis: 1, minQty: 4, step: 4, inBox: { qty: 4, unit: "canister" } },
  "sterilization-pouches": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 200, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "microscope-slides": { unit: "pack", priceBasis: 1, minQty: 20, step: 20, inPack: { qty: 50, unit: "pcs" }, inBox: { qty: 20, unit: "pack" } },
  "centrifuge-tubes": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 100, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "fluoro-film-roll": { unit: "roll", priceBasis: 1, minQty: 10, step: 10, inBox: { qty: 10, unit: "roll" } },
  "developer-fixer-set": { unit: "set", priceBasis: 1, minQty: 1, step: 1 },
  "dry-film-35x43": { unit: "pack", priceBasis: 1, minQty: 5, step: 5, inPack: { qty: 100, unit: "sheet" }, inBox: { qty: 5, unit: "pack" } },
  "dry-film-25x30": { unit: "pack", priceBasis: 1, minQty: 5, step: 5, inPack: { qty: 100, unit: "sheet" }, inBox: { qty: 5, unit: "pack" } },
  "us-gel-5l": { unit: "canister", priceBasis: 1, minQty: 1, step: 1, inBox: { qty: 4, unit: "canister" } },
  "ct-injector-set": { unit: "pcs", priceBasis: 1, minQty: 25, step: 25, inBox: { qty: 25, unit: "pcs" } },
  "exam-couch-paper": { unit: "roll", priceBasis: 1, minQty: 12, step: 12, inBox: { qty: 12, unit: "roll" } },
  "crutch-tips": { unit: "pair", priceBasis: 1, minQty: 50, step: 50, inBox: { qty: 50, unit: "pair" } },
  "kit-refill": { unit: "pcs", priceBasis: 1, minQty: 1, step: 1 },
  "triangular-bandage": { unit: "pcs", priceBasis: 1, minQty: 100, step: 100, inBox: { qty: 100, unit: "pcs" } },
  "cpr-mask": { unit: "pcs", priceBasis: 1, minQty: 25, step: 25, inBox: { qty: 25, unit: "pcs" } },
  "suture-material": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 12, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "gloves-surgical-sterile": { unit: "pack", priceBasis: 1, minQty: 4, step: 4, inPack: { qty: 50, unit: "pair" }, inBox: { qty: 4, unit: "pack" } },
  "surgical-gown-sterile": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: { qty: 10, unit: "pcs" }, inBox: { qty: 10, unit: "pack" } },
  "antiseptic-skin": { unit: "bottle", priceBasis: 1, minQty: 12, step: 12, inBox: { qty: 12, unit: "bottle" } },
  "surface-disinfectant": { unit: "canister", priceBasis: 1, minQty: 4, step: 4, inBox: { qty: 4, unit: "canister" } },
  "hand-gel": { unit: "bottle", priceBasis: 1, minQty: 12, step: 12, inBox: { qty: 12, unit: "bottle" } },
};

export const NEW_DISPLAY_ONLY: Record<string, Packaging & { unit: SaleUnit }> = {
  "ringer-400": { unit: "bottle", inBox: { qty: 20, unit: "bottle" }, container: { ru: "400 мл", kk: "400 мл", en: "400 ml" } },
};
