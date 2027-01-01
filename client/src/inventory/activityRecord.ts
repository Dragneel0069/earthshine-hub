import type { Tables } from "../integrations/supabase/types.ts";
import { itemSchema, yearOf, type Item } from "./model.ts";

export function activityFromDb(row: Tables<"emissions_records">): Item {
  return itemSchema.parse({
    id: row.id,
    date: row.reporting_period_start,
    end: row.reporting_period_end,
    site: row.facility_location ?? "",
    note: row.notes ?? "",
    quantity: row.activity_data,
    kg: row.co2e_kg,
    status: row.status,
    updated: row.updated_at ?? undefined,
    factor: {
      key: row.sub_category ?? "legacy",
      label: row.source || row.category,
      scope: row.scope,
      category: row.category,
      unit: row.activity_unit,
      rate: row.emission_factor,
      source: row.emission_factor_source ?? "Unspecified",
    },
  });
}
export function activityFields(item: Item) {
  return {
    category: item.factor.category,
    sub_category: item.factor.key,
    source: item.factor.label,
    scope: item.factor.scope,
    activity_data: item.quantity,
    activity_unit: item.factor.unit,
    co2e_kg: item.kg,
    emission_factor: item.factor.rate,
    emission_factor_source: item.factor.source,
    facility_location: item.site,
    notes: item.note,
    reporting_period_start: item.date,
    reporting_period_end: item.end || item.date,
    reporting_year: yearOf(item.date),
  };
}
