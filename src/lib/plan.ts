/** A plan's name with its quantity, "5 × Student". Mirrors public.plan_label in the database. */
export function planLabel(name: string, quantity = 1) {
  return quantity > 1 ? `${quantity} × ${name}` : name;
}
