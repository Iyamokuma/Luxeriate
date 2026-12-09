import { quantity } from "@/lib/format";

const SHORT: Record<string, string> = {
  kg: "kg",
  kgs: "kg",
  kilograms: "kg",
  g: "g",
  litres: "L",
  litre: "L",
  liters: "L",
  liter: "L",
  l: "L",
  ml: "ml",
};

const SINGULAR: Record<string, string> = {
  packs: "pack",
  tins: "tin",
  cartons: "carton",
  tubers: "tuber",
  bags: "bag",
  bottles: "bottle",
  crates: "crate",
  pieces: "piece",
  sachets: "sachet",
  cups: "cup",
  baskets: "basket",
  paints: "paint",
  bunches: "bunch",
  tubs: "tub",
  "custard rubbers": "custard rubber",
};

const FRACTIONS: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };

/** The unit for an item that comes in the box with no set quantity (spices, onions, stockfish). */
export const INCLUDED = "included";

/** "50 kg", "25 L", "1 carton", "12 tins", "½ carton", "Included" */
export function qtyLabel(q: number | string, unit: string | null | undefined) {
  const n = Number(q);
  const u = (unit ?? "").trim();
  const lower = u.toLowerCase();
  if (lower === INCLUDED) return "Included";
  const num = FRACTIONS[String(n)] ?? quantity(n);
  if (!u) return num;
  if (SHORT[lower]) return `${num} ${SHORT[lower]}`;
  if (n <= 1 && SINGULAR[lower]) return `${num} ${SINGULAR[lower]}`;
  return `${num} ${u}`;
}
