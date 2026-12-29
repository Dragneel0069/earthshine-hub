import { currentYear, factors, makeItem, type Item } from "./model.ts";

// Synthetic monthly activity for a fictional company. No report or KPI fixtures.
export const demoYear = Math.min(2025, currentYear() - 1);
export function sample(): Item[] {
  const rows: Item[] = [];
  const activity: Record<string, number[]> = {
    diesel: [
      7400, 8700, 6550, 8930, 8110, 10500, 9000, 9250, 6940, 7980, 5660, 6140,
    ],
    gas: [
      2000, 2300, 2560, 2100, 3000, 3840, 1960, 2130, 1880, 2310, 2190, 1960,
    ],
    grid: [
      55200, 65100, 55600, 72700, 66200, 75300, 59000, 67200, 56100, 64400,
      59800, 74600,
    ],
    freight: [
      144000, 172000, 126000, 151000, 201000, 195000, 163000, 182000, 130000,
      193000, 155000, 131000,
    ],
    flight: [
      90200, 115000, 94000, 132000, 128000, 153000, 109000, 114000, 134000,
      164000, 137000, 102000,
    ],
    landfill: [
      8400, 12200, 7100, 9700, 15500, 13600, 10200, 12700, 11500, 13300, 10600,
      8400,
    ],
  };
  for (const year of [demoYear, demoYear - 1]) {
    const library = factors(year);
    Object.entries(activity).forEach(([key, volumes], index) => {
      const factor = library.find((f) => f.key === key)!;
      volumes.forEach((value, i) => {
        const month = ((i + 3) % 12) + 1;
        const date = `${i > 8 ? year + 1 : year}-${String(month).padStart(2, "0")}-${[23, 16, 28, 25, 18, "09"][index]}`;
        const volume =
          year === demoYear
            ? value
            : Math.round(value * (1.12 + 0.07 * Math.sin(i + index)));
        rows.push(
          makeItem(
            factor,
            volume,
            date,
            [
              "Pune plant",
              "Pune plant",
              "Bengaluru HQ",
              "Pune plant",
              "Bengaluru HQ",
              "Pune plant",
            ][index],
            "Illustrative activity",
          ),
        );
      });
    });
  }
  return rows;
}
