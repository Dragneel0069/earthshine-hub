import Papa from "papaparse";
import { zipSync, strToU8 } from "fflate";
import {
  disclosures,
  documentBytes,
  lookup,
  report,
  saveBlob,
  type Snapshot,
} from "./api";

const encode = (value: unknown) => strToU8(JSON.stringify(value, null, 2));
const csv = (rows: (string | number)[][]) =>
  strToU8(
    "\ufeff" + Papa.unparse(rows, { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }),
  );
export async function auditorFile(args: Record<string, unknown>) {
  const snapshot = await report<Snapshot>("view", args);
  const { meta, pack } = snapshot;
  const original = await documentBytes(args);
  const registry = await lookup(meta.id);
  if (original.hash !== meta.fileHash || registry.sha256 !== meta.fileHash)
    throw Error("The registered PDF fingerprint does not match.");
  const files: Record<string, Uint8Array> = {
    "original.pdf": original.bytes,
    "signature.json": encode(registry),
    "inventory.json": encode({ schema: "zerograph.inventory.v1", ...snapshot }),
    "disclosures.csv": csv([
      ["Reference", "Indicator", "Value", "Unit", "Basis"],
      ...disclosures(pack),
    ]),
  };
  const manifest = [
    [
      "Entry",
      "Activity ID",
      "Date",
      "Site",
      "Source",
      "Scope",
      "Quantity",
      "Unit",
      "kg per unit",
      "Factor reference",
      "kg CO2e",
      "Basis",
      "Evidence file",
      "SHA-256",
      "Note",
    ],
  ] as (string | number)[][];
  let size = original.bytes.length;
  for (const [i, r] of pack.rows.entries()) {
    const ev = r.proof;
    let name = "";
    if (ev?.id && ev.hash) {
      const file = await documentBytes(args, ev.id);
      if (file.hash !== ev.hash)
        throw Error("An attachment differs from the frozen report.");
      size += file.bytes.length;
      if (size > 64 * 1024 * 1024)
        throw Error(
          "This file set exceeds 64 MiB. Download the individual documents in the inventory.",
        );
      name = "evidence/" + (i + 1) + "-" + ev.id + "." + file.ext;
      files[name] = file.bytes;
    }
    manifest.push([
      i + 1,
      r.id,
      r.date,
      r.site,
      r.factor.label,
      r.factor.scope,
      r.quantity,
      r.factor.unit,
      r.factor.rate,
      r.factor.source,
      r.kg,
      ev?.kind || "",
      name,
      ev?.hash || "",
      ev?.note || "",
    ]);
  }
  files["evidence.csv"] = csv(manifest);
  const check = await report<Snapshot>("view", args);
  if (check.meta.state !== meta.state)
    throw Error("Version status changed. Refresh and retry.");
  const bytes = new Uint8Array(zipSync(files, { level: 0 }));
  saveBlob(
    "ZeroGraph-private-" + meta.id + ".zip",
    new Blob([bytes], { type: "application/zip" }),
  );
}
