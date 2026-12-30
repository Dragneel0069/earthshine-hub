// Accept Indian and international thousands grouping. A decimal comma or
// malformed OCR result must never become a much larger positive quantity.
const quantityPattern =
  /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d+)?$/;

export function extractBill(text: string) {
  const normalized = text.replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ");
  const matches = normalized.matchAll(
    /(?<![\d.,])([0-9][0-9,]*(?:\.\d+)?)\s*(kwh\b|units?\b|litres?\b|liters?\b|ltr\b|L\b|kg\b)/gi,
  );
  const seen = new Set<string>();
  const suggestions = [];
  let previousEnd = 0;
  for (const m of matches) {
    const before = normalized.slice(Math.max(previousEnd, m.index - 55), m.index);
    const end = m.index + m[0].length;
    previousEnd = end;
    if (!quantityPattern.test(m[1]) || /[-−]\s*$/.test(before)) continue;
    const n = Number(m[1].replace(/,/g, ""));
    if (!(n > 0 && n <= 1e12)) continue;
    const context = normalized.slice(Math.max(0, m.index - 55), end + 14);
    const unit = m[2].toLowerCase();
    // Stop at the preceding quantity and line break to avoid assigning a
    // neighbouring item's fuel to this row. Also allow "10 litres of diesel".
    const prefix = before.split("\n").pop() ?? "";
    const suffix = normalized.slice(end, end + 20);
    const fuel = (
      prefix.match(/\b(?:diesel|HSD|petrol|LPG)\b/gi)?.at(-1) ??
      suffix.match(/^ *(?:of +)?(diesel|HSD|petrol|LPG)\b(?! *\d)/i)?.[1]
    )?.toLowerCase();
    const key =
      unit === "kwh" || unit.startsWith("unit")
        ? "grid"
        : unit === "kg"
          ? fuel === "lpg" ? "lpg" : ""
          : fuel === "diesel" || fuel === "hsd"
            ? "diesel"
            : fuel === "petrol" ? "petrol" : "";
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
