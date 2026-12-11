import type { StaticImageData } from "next/image";
import beans from "@/assets/food/beans.jpg";
import egusi from "@/assets/food/egusi.jpg";
import jollof from "@/assets/food/jollof.jpg";
import marketIbadan from "@/assets/food/market-ibadan.jpg";
import marketStall from "@/assets/food/market-stall.jpg";
import peppers from "@/assets/food/peppers.jpg";
import plantain from "@/assets/food/plantain.jpg";
import rice from "@/assets/food/rice.jpg";
import riceStew from "@/assets/food/rice-stew.jpg";
import tomatoes from "@/assets/food/tomatoes.jpg";
import tubers from "@/assets/food/tubers.jpg";
import luxBox from "@/assets/food/luxuriate-box.jpg";
import luxPalmOil from "@/assets/food/luxuriate-palm-oil.jpg";
import luxProvisions from "@/assets/food/luxuriate-provisions.jpg";
import luxYams from "@/assets/food/luxuriate-yams.jpg";
import luxDistribution from "@/assets/food/luxuriate-distribution.jpg";
import luxOilRows from "@/assets/food/luxuriate-oil-rows.jpg";
import luxRiceProvisions from "@/assets/food/luxuriate-rice-provisions.jpg";

/**
 * `bg` is the photo's own backdrop colour, so its frame blends in while it
 * loads and at the edges. `position` is where to crop it in a square frame.
 */
export type FoodPhoto = { src: StaticImageData; alt: string; label: string; bg?: string; position?: string };

/**
 * Foodstuff photography used across the website. The `lux*` photos are
 * Luxuriate Mart's own (supplied by the business, December 2026); the rest
 * are from Unsplash under the Unsplash License (free for commercial use).
 */
export const FOOD = {
  luxBox: {
    src: luxBox,
    alt: "A Luxuriate Mart box packed with rice, spaghetti, noodles, milk, cereal, vegetable oil, sugar and more",
    label: "The full box",
    bg: "#efdbc8",
  },
  luxProvisions: {
    src: luxProvisions,
    alt: "A Luxuriate Mart tray of parboiled rice, groundnut oil, milk, noodles, tomato paste, sugar and seasoning",
    label: "Provisions",
    bg: "#f8f7f9",
  },
  luxYams: { src: luxYams, alt: "Tubers of yam in a green Luxuriate Mart tray", label: "Yam", bg: "#f9e6cc" },
  luxPalmOil: { src: luxPalmOil, alt: "Three jerrycans of palm oil with the Luxuriate Mart label", label: "Palm oil", bg: "#f2dcc8" },
  luxDistribution: {
    src: luxDistribution,
    alt: "A Luxuriate Mart Foodstuff Distribution banner behind bags of rice, yam, plantain, noodles, oil, cornflakes, custard, milk and more",
    label: "Distribution day",
    bg: "#d9cfbf",
  },
  luxOilRows: {
    src: luxOilRows,
    alt: "Rows of jerrycans of palm oil labelled Luxuriate Mart Foodstuff Contribution, ready for customers",
    label: "Palm oil",
    bg: "#b9b2a8",
  },
  luxRiceProvisions: {
    src: luxRiceProvisions,
    alt: "A 25 kg bag of Mango parboiled rice with palm oil, vegetable oil, salt, seasoning and tomato mix in front of a Luxuriate Mart banner",
    label: "Rice & provisions",
    bg: "#8e7b54",
  },
  tubers: { src: tubers, alt: "A pile of freshly harvested tubers", label: "Tubers" },
  rice: { src: rice, alt: "Uncooked long-grain rice", label: "Rice" },
  beans: { src: beans, alt: "Dried beans of different colours", label: "Beans" },
  peppers: { src: peppers, alt: "Red and yellow scotch bonnet peppers", label: "Pepper" },
  tomatoes: { src: tomatoes, alt: "A heap of ripe tomatoes", label: "Tomatoes" },
  plantain: { src: plantain, alt: "Bunches of green plantain", label: "Plantain" },
  marketIbadan: { src: marketIbadan, alt: "Grains and spices in bowls at a market in Ibadan", label: "Market fresh" },
  marketStall: { src: marketStall, alt: "Fruit, vegetables and grains at a busy market stall", label: "Market fresh" },
  egusi: { src: egusi, alt: "A bowl of egusi soup with assorted meat", label: "Egusi" },
  jollof: { src: jollof, alt: "A plate of jollof rice with grilled fish", label: "Jollof" },
  riceStew: { src: riceStew, alt: "White rice with vegetable stew", label: "Rice & stew" },
} satisfies Record<string, FoodPhoto>;

/**
 * The homepage's sliding strip: Luxuriate's own photos (real distribution-day
 * shots and the business's studio pictures) with a few market staples between.
 * Eleven frames, so one pass is wider than a 2560px screen.
 */
export const PANTRY: FoodPhoto[] = [
  FOOD.luxRiceProvisions,
  FOOD.luxBox,
  FOOD.tubers,
  FOOD.luxYams,
  { ...FOOD.luxDistribution, position: "50% 38%" },
  FOOD.peppers,
  FOOD.luxProvisions,
  { ...FOOD.luxOilRows, position: "35% 70%" },
  FOOD.plantain,
  FOOD.luxPalmOil,
  FOOD.rice,
];
