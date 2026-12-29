type Scope = 1 | 2 | 3;
export type Factor = {
  key: string;
  label: string;
  category: string;
  scope: Scope;
  unit: string;
  rate: number | null;
  source: string;
};
export const fy = (year: number) => `FY ${year}–${String(year + 1).slice(-2)}`;
// CEA v22 Annexure I. t CO2/MWh is numerically equivalent to kg CO2/kWh.
const grid: Record<number, number> = {
  2019: 0.713,
  2020: 0.703,
  2021: 0.715,
  2022: 0.716,
  2023: 0.727,
  2024: 0.71,
  2025: 0.675,
};
export function factors(year: number): Factor[] {
  const vintage = Math.min(2025, year);
  const uk = (
    key: string,
    label: string,
    scope: Scope,
    category: string,
    unit: string,
    rate: number,
    row: string,
  ): Factor => ({
    key,
    label,
    scope,
    category,
    unit,
    rate,
    source: "UK DESNZ 2025 · " + row,
  });
  return [
    {
      key: "grid",
      label: "Grid electricity",
      scope: 2,
      category: "Electricity",
      unit: "kWh",
      rate: grid[vintage] ?? null,
      source: `CEA India v22 · ${fy(vintage)} · CO₂ only${year !== vintage ? " (proxy)" : ""}`,
    },
    uk(
      "diesel",
      "Diesel (mineral)",
      1,
      "Fuel combustion",
      "L",
      2.66155,
      "1_101_1012_8_1",
    ),
    uk(
      "petrol",
      "Petrol (mineral)",
      1,
      "Fuel combustion",
      "L",
      2.33984,
      "1_101_1018_8_1",
    ),
    uk(
      "gas",
      "Natural gas",
      1,
      "Fuel combustion",
      "m³",
      2.06672,
      "1_100_1004_1_1",
    ),
    uk("lpg", "LPG", 1, "Fuel combustion", "kg", 2.93936095, "1_100_1003_15_1"),
    uk(
      "r410a",
      "R410A leakage",
      1,
      "Refrigerants",
      "kg",
      1924,
      "3_201_2158_3_1",
    ),
    uk(
      "flight",
      "International flight (non-UK, economy, no RF)",
      3,
      "Business travel",
      "passenger-km",
      0.06449,
      "21_316_3181_11_1",
    ),
    uk(
      "rail",
      "Rail travel (UK average)",
      3,
      "Business travel",
      "passenger-km",
      0.03546,
      "25_315_3147_11_1",
    ),
    uk(
      "car",
      "Business travel by car (average)",
      3,
      "Business travel",
      "vehicle-km",
      0.16725,
      "25_301_3074_4_1",
    ),
    uk(
      "freight",
      "Road freight (average diesel HGV)",
      3,
      "Freight",
      "tonne-km",
      0.10163,
      "27_304_3140_14_1",
    ),
    uk(
      "landfill",
      "Commercial waste to landfill",
      3,
      "Waste",
      "kg",
      0.5205327,
      "20_507_5313_15_1",
    ),
    uk(
      "paper",
      "Virgin paper purchases",
      3,
      "Purchased goods",
      "kg",
      1.3450779,
      "19_506_5164_15_1",
    ),
    // CEA v22 Appendix B final row includes oxidation. g/MJ equals kg/GJ.
    ...(
      [
        ["coal", "Indian coal", 90.6],
        ["imported-coal", "Imported coal", 85.2],
        ["lignite", "Lignite", 100.5],
        ["gas", "Gas", 49.4],
        ["oil", "Oil", 71.9],
        ["diesel", "Diesel", 69.1],
        ["naphtha", "Naphtha", 66.0],
      ] as const
    ).map(([key, label, rate]): Factor => ({
      key: "cea-" + key,
      label: label + " · power generation (GCV)",
      category: "Stationary generation",
      scope: 1,
      unit: "GJ",
      rate,
      source: "CEA India v22 · Appendix B · GCV · CO₂ only",
    })),
  ];
}
