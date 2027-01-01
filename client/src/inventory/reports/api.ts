import {invoke} from "../request"
import { supabase } from "@/integrations/supabase/client";
import {
  type Pack,
  type Version,
  type Proof,
} from "../../../supabase/functions/issue-inventory/core.ts";
export * from "../../../supabase/functions/issue-inventory/core.ts";
export type Meta = Version & {
  state: "review" | "returned" | "revoked" | "issued" | "superseded";
  mine: boolean;
  reason?: string;
  fileHash?: string;
};
export type Exchange = {
  id: string;
  org: string;
  year: number;
  kind: "supplier" | "audit";
  recipient: string;
  firm: string;
  topic: string;
  expires: string;
  created?: string;
  report?: string;
  submitted?: string;
  responded?: string;
  revoked?: string;
  decision?: string;
  response?: {
    file: Proof;
    note: string;
    provider?: { body: string; scope: string; accreditation: string };
    opinion?: string;
    level?: string;
    criteria?: string;
    source?: string;
    date?: string;
    category?: number;
    site?: string;
    quantity?: number;
    unit?: string;
    rate?: number;
  };
};
export type Inventory = { pack: Pack; versions: Meta[]; requests: Exchange[] };
export type Snapshot = { pack: Pack; meta: Meta };
export type Registry = {
  id: string;
  year: number;
  status: string;
  version: number;
  issued: string;
  sha256: string;
  digest: string;
  signature: string;
  key: string;
  assurance: string;
};
type Params = Record<string, unknown>;
const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string,
  body: Params,
) => Promise<{ data: unknown; error: { message: string } | null }>;
export async function report<T = unknown>(task: string, args: Params = {}) {
  const { data, error } = await rpc("report_workspace", { task, args });
  if (error) throw Error(error.message);
  return data as T;
}
export type SupplierInvitation = { email: string; firm: string; topic: string };

export async function createSupplierRequests(ref: Params, invitations: SupplierInvitation[]) {
  const { data, error } = await rpc("create_supplier_requests", {
    org: ref.org,
    fy: ref.year,
    invitations,
  });
  if (error) throw Error(error.message);
  return data as { created: number; skipped: number };
}

export const reportIdPattern = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
export const reportIdHint = "Enter the complete report ID printed on the cover.";
export async function lookup(id: string) {
  if (!reportIdPattern.test(id)) throw Error(reportIdHint);
  const { data, error } = await rpc("verify_inventory", { report_id: id });
  if (error)
    throw Error(
      "Registry unavailable. Try again before relying on this report.",
    );
  if (!data) throw Error("No issued document found for this ID.");
  const record = data as Registry;
  if (
    record.id !== id.toLowerCase() ||
    !["issued", "superseded", "revoked"].includes(record.status) ||
    typeof record.issued !== "string"
  )
    throw Error("Could not confirm this report. Check the ID and try again.");
  return record;
}
export async function issue(ref: Params) {
  const { data, error } = await invoke("issue-inventory", {
    body: ref,
  });
  if (error || !data?.id) {
    const body = await error?.context?.json?.().catch(() => null);
    throw Error(
      body?.error || "Issuance could not be confirmed. Check version history.",
    );
  }
}
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const raw = (s: string) =>
  Uint8Array.from(s.match(/../g)!, (b) => parseInt(b, 16));
export async function checkPDF(f: File, r: Registry) {
  if (f.size > 4194304) return false;
  const bytes = await f.arrayBuffer();
  if (hex(await crypto.subtle.digest("SHA-256", bytes)) !== r.sha256)
    return false;
  const key = await crypto.subtle.importKey(
    "raw",
    raw(r.key),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    raw(r.signature),
    bytes,
  );
}
export function saveBlob(name: string, blob: Blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
export function jsonFile(name: string, value: unknown) {
  saveBlob(
    "ZeroGraph-" + name + ".json",
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
}
export async function attachment(input: File) {
  if (
    !input?.size ||
    input.size > 4194304 ||
    !["application/pdf", "image/jpeg", "image/png"].includes(input.type)
  )
    throw Error("Choose a PDF, JPEG or PNG up to 4 MiB.");
  const bytes = new Uint8Array(await input.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return { media: input.type, name: input.name, data: btoa(binary) };
}
export async function documentBytes(ref: Params, fileId?: string) {
  const f = await report<{
    name: string;
    data: string;
    media: string;
    hash: string;
  }>(fileId ? "file" : "pdf", { ...ref, fileId });
  const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
  if (hex(await crypto.subtle.digest("SHA-256", bytes)) !== f.hash)
    throw Error("File integrity check failed.");
  const ext = (
    {
      "application/pdf": "pdf",
      "image/jpeg": "jpg",
      "image/png": "png",
    } as Record<string, string>
  )[f.media];
  if (!ext) throw Error("Unsupported document.");
  return {
    bytes,
    hash: f.hash,
    ext,
    name:
      f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[^a-zA-Z0-9_-]/g, "_") +
      "." +
      ext,
  };
}
export async function retrieve(ref: Params, fileId?: string) {
  const { name, bytes } = await documentBytes(ref, fileId);
  saveBlob(name, new Blob([bytes], { type: "application/octet-stream" }));
}
