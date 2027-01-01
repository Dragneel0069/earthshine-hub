export type RegisterField = readonly [key: string, label: string];
export type RegisterDefinition = {
  id: string;
  title: string;
  description: string;
  fields: readonly RegisterField[];
  required: readonly string[];
  source?: readonly [label: string, url: string];
};

export const disclosureRegisters: readonly RegisterDefinition[] = [
  {
    id: "csrd", title: "CSRD disclosure index",
    description: "Index material topics, applicable ESRS disclosures and their evidence. Record the applicability decision before assembling the sustainability statement.",
    fields: [["topic", "Material topic"], ["reference", "ESRS requirement"], ["decision", "Applicability and rationale"], ["location", "Statement section or page"], ["entity", "Reporting entity or boundary"]],
    required: ["topic", "reference", "decision"],
    source: ["EU sustainability reporting directive", "https://eur-lex.europa.eu/eli/dir/2022/2464/oj"],
  },
  {
    id: "ifrs-s1", title: "IFRS S1 disclosure register",
    description: "Record sustainability risks and opportunities, financial effects and links to the financial statements. Use the climate workpaper separately for selected IFRS S2 metrics.",
    fields: [["topic", "Risk or opportunity"], ["pillar", "Governance, strategy, risk management or metrics and targets"], ["horizon", "Time horizon"], ["financial", "Financial effects and uncertainty"], ["statement", "Financial statement reference"]],
    required: ["topic", "pillar", "horizon"],
    source: ["IFRS S1 standard overview", "https://www.ifrs.org/issued-standards/ifrs-sustainability-standards-navigator/ifrs-s1-general-requirements/"],
  },
  {
    id: "esrs", title: "ESRS disclosure index",
    description: "Track disclosure requirements for material topics across the ESRS. Record applicability and supporting information for each reference.",
    fields: [["topic", "ESRS topic"], ["reference", "Disclosure requirement or datapoint"], ["decision", "Applicability or omission rationale"], ["location", "Statement location"]],
    required: ["topic", "reference", "decision"],
    source: ["Official ESRS text", "https://eur-lex.europa.eu/eli/reg_del/2023/2772/oj"],
  },
  {
    id: "cdp", title: "CDP response register",
    description: "Use the question IDs from the questionnaire issued to your organization. Track each response, evidence and approval before entering it in the disclosure portal.",
    fields: [["version", "Questionnaire year and version"], ["reference", "Question ID"], ["topic", "Question topic"], ["response", "Draft response"]],
    required: ["version", "reference", "response"],
    source: ["CDP disclosure resources", "https://www.cdp.net/en/disclose"],
  },
  {
    id: "gri", title: "GRI content index",
    description: "Record applicable Universal, Sector and Topic Standards, disclosures and omission reasons. Add report locations using the selected edition.",
    fields: [["standard", "Standard and edition"], ["reference", "Disclosure reference"], ["topic", "Material topic"], ["location", "Report section, page or omission reason"]],
    required: ["standard", "reference", "location"],
    source: ["GRI Standards", "https://www.globalreporting.org/standards/"],
  },
  {
    id: "tcfd", title: "TCFD disclosure register",
    description: "Organize supporting material under governance, strategy, risk management, and metrics and targets. Use the applicable disclosure requirements for the reporting year.",
    fields: [["pillar", "TCFD pillar"], ["reference", "Recommended disclosure reference"], ["response", "Draft response"], ["location", "Report location"]],
    required: ["pillar", "reference", "response"],
    source: ["TCFD recommendations", "https://www.fsb-tcfd.org/recommendations/"],
  },
  {
    id: "sasb", title: "SASB industry metrics register",
    description: "Record the applicable industry standard and metric IDs. Capture the measured value, unit and boundary with supporting material.",
    fields: [["industry", "Industry standard and edition"], ["reference", "Metric ID"], ["value", "Measured value or narrative"], ["unit", "Unit or basis"], ["boundary", "Reporting boundary"]],
    required: ["industry", "reference", "value", "unit"],
    source: ["SASB Standards", "https://sasb.ifrs.org/standards/"],
  },
  {
    id: "eudr", title: "EUDR due diligence register",
    description: "Link a commodity lot to production plots, geolocation evidence, legality records, and the risk and mitigation decision. Retain plot files in your evidence system.",
    fields: [["lot", "Commodity lot and product code"], ["origin", "Country of production"], ["plot", "Plot IDs and geolocation file reference"], ["production", "Production date or period"], ["legality", "Legality evidence reference"], ["risk", "Risk assessment and mitigation"]],
    required: ["lot", "origin", "plot", "production", "legality", "risk"],
    source: ["EU deforestation regulation", "https://eur-lex.europa.eu/eli/reg/2023/1115/oj"],
  },
  {
    id: "gresb", title: "GRESB evidence register",
    description: "Track the assessment version, property boundaries, indicators and evidence for the relevant real estate or infrastructure assessment.",
    fields: [["version", "Assessment year and type"], ["asset", "Asset or portfolio reference"], ["indicator", "Indicator ID"], ["coverage", "Reporting coverage and data gaps"], ["response", "Draft response or measured value"]],
    required: ["version", "asset", "indicator", "coverage"],
    source: ["GRESB assessment resources", "https://www.gresb.com/"],
  },
  {
    id: "brsr-index", title: "BRSR filing preparation index",
    description: "Map exchange filing fields to reported values and evidence. Record the taxonomy applied to the reporting year and retain the completed index for filing review.",
    fields: [["taxonomy", "Exchange taxonomy and edition"], ["reference", "BRSR field or XBRL concept"], ["value", "Draft value"], ["unit", "Unit or reporting basis"], ["context", "Entity, period and applicable dimensions"]],
    required: ["taxonomy", "reference", "value", "unit", "context"],
    source: ["SEBI BRSR Core circular", "https://www.sebi.gov.in/legal/circulars/jul-2023/brsr-core-framework-for-assurance-and-esg-disclosures-for-value-chain_73854.html"],
  },
];

export const specialistRegisters: readonly RegisterDefinition[] = [
  {
    id: "product-passport", title: "Digital Product Passport data register",
    description: "Assemble identifiers, materials, repair information and lifecycle evidence by product model or batch. Review the fields required by the applicable product rules before publication.",
    fields: [["product", "Product model or batch ID"], ["identifier", "Persistent identifier"], ["operator", "Responsible economic operator"], ["materials", "Materials and components"], ["circularity", "Repair, reuse or recycling instructions"], ["visibility", "Intended access level"]],
    required: ["product", "identifier", "operator", "materials", "visibility"],
    source: ["EU ecodesign regulation", "https://eur-lex.europa.eu/eli/reg/2024/1781/oj"],
  },
  {
    id: "epd", title: "EPD preparation register",
    description: "Record the declared unit, product category rules, lifecycle modules and verified impact data for an environmental product declaration draft.",
    fields: [["product", "Product and manufacturing site"], ["unit", "Declared or functional unit"], ["pcr", "Program and product category rules"], ["module", "Lifecycle module"], ["indicator", "Impact indicator and method"], ["value", "Measured value and unit"]],
    required: ["product", "unit", "pcr", "module", "indicator", "value"],
  },
  {
    id: "environment-observations", title: "Environmental observation register",
    description: "Review observations from satellite imagery or other monitoring sources supplied by your organization. Record the area, product, timeframe and interpretation behind each finding.",
    fields: [["area", "Site or area boundary reference"], ["dataset", "Imagery product, scene or observation ID"], ["period", "Observation date or period"], ["metric", "Indicator and unit"], ["finding", "Finding and uncertainty"]],
    required: ["area", "dataset", "period", "metric", "finding"],
  },
  {
    id: "ehs-actions", title: "EHS incidents and corrective actions",
    description: "Record workplace incidents and environmental findings with follow-up actions, owners and closure evidence. Use internal references and avoid personal or medical details.",
    fields: [["incident", "Incident or finding reference"], ["date", "Occurrence date"], ["site", "Site"], ["classification", "Classification and severity"], ["action", "Immediate and corrective action"], ["due", "Correction due date"]],
    required: ["incident", "date", "site", "classification", "action"],
  },
  {
    id: "challenges", title: "Employee sustainability campaigns",
    description: "Plan team challenges and track aggregate participation and outcomes. Record the measurement basis for any reported environmental result.",
    fields: [["campaign", "Campaign and team"], ["period", "Start and end period"], ["action", "Challenge activity"], ["target", "Participation target"], ["actual", "Aggregate participation and outcome"], ["basis", "Outcome measurement basis"]],
    required: ["campaign", "period", "action", "target"],
  },
  {
    id: "cbam-tracker", title: "CBAM shipment evidence register",
    description: "Link shipment calculations to customs classifications, production installations and supporting declarations. Track filing-period evidence separately for each shipment.",
    fields: [["shipment", "Shipment or customs reference"], ["commodity", "Commodity and CN code"], ["installation", "Production installation and origin"], ["period", "Reporting period"], ["basis", "Embedded emissions worksheet reference"], ["review", "Verification or declaration reference"]],
    required: ["shipment", "commodity", "installation", "period", "basis"],
    source: ["EU CBAM regulation", "https://eur-lex.europa.eu/eli/reg/2023/956/oj"],
  },
];
