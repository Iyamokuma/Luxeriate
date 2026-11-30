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

export type FoodPhoto = { src: StaticImageData; alt: string; label: string };

/**
 * Foodstuff photography used across the website. All images are from
 * Unsplash under the Unsplash License (free for commercial use).
 */
export const FOOD = {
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

/** The staples, in the order they appear in the pantry strip. */
export const PANTRY: FoodPhoto[] = [FOOD.rice, FOOD.beans, FOOD.tubers, FOOD.peppers, FOOD.tomatoes, FOOD.plantain, FOOD.marketIbadan];
