const instance = "http://www.xbrl.org/2003/instance";
const schemaInstance = "http://www.w3.org/2001/XMLSchema-instance";

export type FilingFact = {
  concept: string;
  namespace: string;
  value: string;
  decimals: string;
  unit: string;
  repeated: boolean;
};

export type FilingContext = {
  id: string;
  entity: string;
  facts: FilingFact[];
};

function child(parent: Element, name: string) {
  return Array.from(parent.children).find((e) => e.namespaceURI === instance && e.localName === name);
}

function nameKey(element: Element, name: string) {
  const [prefix, local] = name.includes(":") ? name.split(":", 2) : [null, name];
  const uri = element.lookupNamespaceURI(prefix);
  return uri && local ? "{" + uri + "}" + local : "";
}

function unitSide(container: Element) {
  const measures = Array.from(container.children).filter((e) => e.namespaceURI === instance && e.localName === "measure");
  if (!measures.length) return null;
  const names = measures.map((e) => e.textContent?.trim() || "");
  const keys = measures.map((e, index) => nameKey(e, names[index]));
  if (keys.some((key) => !key)) return null;
  return { label: names.join(" × "), key: JSON.stringify(keys.sort()) };
}

function readUnit(element: Element) {
  const division = child(element, "divide");
  if (!division) return unitSide(element);
  const top = child(division, "unitNumerator");
  const bottom = child(division, "unitDenominator");
  const numerator = top && unitSide(top);
  const denominator = bottom && unitSide(bottom);
  if (!numerator || !denominator) return null;
  return {
    label: numerator.label + " / " + denominator.label,
    key: JSON.stringify([numerator.key, denominator.key]),
  };
}

function decimal(text: string) {
  const parts = /^([+-]?)(\d{0,100})(?:\.(\d{0,100}))?(?:e([+-]?\d{1,3}))?$/i.exec(text);
  if (!parts || !(parts[2] || parts[3])) return null;
  const fraction = parts[3] || "";
  return {
    digits: BigInt((parts[1] === "-" ? "-" : "") + (parts[2] || "0") + fraction),
    places: fraction.length - Number(parts[4] || "0"),
  };
}

export function compareFilingValue(expected: string, fact: Pick<FilingFact, "value" | "decimals">) {
  const a = decimal(expected);
  const b = decimal(fact.value);
  if (!a || !b) return "Unavailable";
  const places = Math.max(a.places, b.places);
  const delta = a.digits * 10n ** BigInt(places - a.places) -
    b.digits * 10n ** BigInt(places - b.places);
  if (delta === 0n) return "Exact match";
  if (!/^[+-]?\d{1,3}$/.test(fact.decimals)) return "Different";
  const accuracy = Number(fact.decimals);
  const magnitude = delta < 0n ? -delta : delta;
  const shift = places - accuracy;
  // At half a reporting unit, leave the tie visible for manual review.
  if (shift > 0 && 2n * magnitude < 10n ** BigInt(shift))
    return "Within declared rounding";
  return "Different";
}

export function readFiling(xml: string, year: number): FilingContext[] {
  if (/<!\s*(?:doctype|entity)\b/i.test(xml)) throw Error("Use an XBRL instance without DTD or entity declarations.");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const root = doc.documentElement;
  if (root.namespaceURI !== instance || root.localName !== "xbrl" || doc.getElementsByTagName("parsererror").length)
    throw Error("Choose a standalone XBRL instance file (.xbrl or .xml).");
  const contexts = new Map<string, FilingContext>();
  const units = new Map<string, ReturnType<typeof readUnit>>();
  const contextIds = new Set<string>();
  for (const e of root.children) {
    const id = e.getAttribute("id") || "";
    if (!id || e.namespaceURI !== instance) continue;
    if (e.localName === "unit") {
      if (units.has(id)) throw Error("Duplicate XBRL unit ID.");
      units.set(id, readUnit(e));
    }
    if (e.localName !== "context") continue;
    if (contextIds.has(id)) throw Error("Duplicate XBRL context ID.");
    contextIds.add(id);
    const period = child(e, "period");
    const entity = child(e, "entity");
    if (!period || !entity || child(entity, "segment") || child(e, "scenario")) continue;
    const entityId = child(entity, "identifier")?.textContent?.trim();
    if (!entityId || child(period, "startDate")?.textContent?.trim() !== year + "-04-01" ||
      child(period, "endDate")?.textContent?.trim() !== (year + 1) + "-03-31") continue;
    contexts.set(id, { id, entity: entityId, facts: [] });
  }
  const seen = new Map<string, FilingFact>();
  for (const e of root.children) {
    const context = contexts.get(e.getAttribute("contextRef") || "");
    const unit = units.get(e.getAttribute("unitRef") || "");
    if (!context || !unit || !e.namespaceURI) continue;
    const key = JSON.stringify([context.id, e.namespaceURI, e.localName, unit.key]);
    const value = e.textContent?.trim() || "";
    const decimals = e.getAttribute("decimals") || "";
    const first = seen.get(key);
    if (first) {
      first.repeated = true;
      continue;
    }
    const fact = {
      concept: e.nodeName, namespace: e.namespaceURI, value, decimals, unit: unit.label, repeated: false,
    };
    seen.set(key, fact);
    if (!e.children.length && !["true", "1"].includes(e.getAttributeNS(schemaInstance, "nil") || "") && decimal(value))
      context.facts.push(fact);
  }
  return Array.from(contexts.values()).filter((context) => context.facts.length);
}
