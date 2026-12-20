export function extractBill(text: string) {
  const normalized = text.replace(/\u00a0/g, " ").replace(/\s+/g, " ");
  const matches = normalized.matchAll(
    /(?:^|[^\d.,])([0-9][0-9,]*(?:\.\d+)?)\s*(kwh\b|units?\b|litres?\b|liters?\b|ltr\b|L\b|kg\b)/gi,
  );
  const seen = new Set<string>();
  const suggestions = [];
  for (const m of matches) {
    const n = Number(m[1].replace(/,/g, ""));
    if (!(n > 0 && n <= 1e12)) continue;
    const context = normalized.slice(
      Math.max(0, m.index - 55),
      m.index + m[0].length + 14,
    );
    const unit = m[2].toLowerCase();
    const key =
      unit === "kwh" || unit.startsWith("unit")
        ? "grid"
        : unit === "kg"
          ? /\bLPG\b/i.test(context)
            ? "lpg"
            : ""
          : /diesel|HSD/i.test(context)
            ? "diesel"
            : /petrol/i.test(context)
              ? "petrol"
              : "";
    if (!key || seen.has(key + n)) continue;
    seen.add(key + n);
    suggestions.push({
      key,
      quantity: String(n),
      unit: key === "grid" ? "kWh" : key === "lpg" ? "kg" : "L",
      context,
    });
    if (suggestions.length === 15) break;
  }
  return suggestions;
}
