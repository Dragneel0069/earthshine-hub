import { amount } from "./calculations.ts";

type ScopeTotals = [number | null, number | null, number | null];
export type EntityInventory = {
  organization: string;
  reportId: string;
  scopes: ScopeTotals;
  ownership: string;
};

export function consolidate(
  inventories: EntityInventory[],
  method: "control" | "equity",
  eliminations: [string, string, string],
) {
  if (inventories.length < 2) throw Error("Select at least two issued entity inventories.");
  if (new Set(inventories.map((item) => item.organization)).size !== inventories.length ||
    new Set(inventories.map((item) => item.reportId)).size !== inventories.length)
    throw Error("Select one inventory per organization.");
  const entities = inventories.map((item) => {
    const share = method === "equity" ? amount(item.ownership, "Equity share (%)", 0.000001, 100) / 100 : 1;
    const included = item.scopes.map((value) => {
      if (value === null) return null;
      if (!Number.isFinite(value) || value < 0) throw Error("An entity has an invalid scope total.");
      return value * share;
    }) as ScopeTotals;
    return { ...item, share, included };
  });
  const scopes = ([0, 1, 2] as const).map((index) => {
    const values = entities.map(({ included }) => included[index]);
    const available = values.filter((value) => value !== null).length;
    const subtotal = values.reduce((sum, value) => sum + (value ?? 0), 0);
    const deduction = eliminations[index].trim()
      ? amount(eliminations[index], "Scope " + (index + 1) + " elimination")
      : 0;
    if (!available && deduction) throw Error("No reported total for scope " + (index + 1) + " to adjust.");
    if (deduction - subtotal > 0.000000001)
      throw Error("Scope " + (index + 1) + " elimination exceeds the included emissions.");
    return { scope: index + 1, subtotal: available ? subtotal : null, deduction,
      result: available ? Math.max(0, subtotal - deduction) : null,
      missing: values.length - available };
  });
  const complete = scopes.every(({ missing }) => missing === 0);
  const total = complete ? scopes.reduce((sum, { result }) => sum + (result ?? 0), 0) : null;
  return { entities, scopes, total, complete };
}
