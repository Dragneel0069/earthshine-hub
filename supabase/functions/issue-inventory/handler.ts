import { jsPDF } from "npm:jspdf@4.2.1";
import { autoTable } from "npm:jspdf-autotable@5.0.9";
import qr from "npm:qrcode-generator@2.0.4";
import { render } from "./render.ts";
import { assess } from "./core.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, body: unknown) =>
  Response.json(body, { status, headers });
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
function base64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 16384)
    s += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(s);
}

export async function handle(req: Request) {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply(405, { error: "POST required" });
  const authorization = req.headers.get("Authorization") || "";
  if (!/^Bearer [^. ]+\.[^. ]+\.[^. ]+$/.test(authorization))
    return reply(401, { error: "Verified sign-in required" });
  try {
    const { org, year, id } = await req.json();
    if (
      ![org, id].every(
        (v) => typeof v === "string" && /^[a-f\d-]{36}$/i.test(v),
      ) ||
      !Number.isInteger(year)
    )
      return reply(400, { error: "Invalid report reference" });
    const url = Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/";
    const prep = await fetch(url + "report_workspace", {
      method: "POST",
      headers: {
        authorization,
        apikey: Deno.env.get("SUPABASE_ANON_KEY")!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ task: "prepare", args: { org, year, id } }),
    });
    if (!prep.ok)
      return reply(403, {
        error:
          "Only a different administrator can approve an unchanged version. Refresh or return it for review.",
      });
    const { pack, meta, user } = await prep.json();
    if (!user || meta.id !== id || meta.mine || meta.state !== "review")
      return reply(403, { error: "Approval denied" });
    if (pack.rows.length > 1500 || JSON.stringify(pack).length > 2200000)
      return reply(413, {
        error:
          "This inventory exceeds the signing limit. Contact support for a large report.",
      });
    const { errors } = assess(pack);
    if (errors.length) return reply(422, { error: errors.join(" ") });
    const pdf = render(
      new jsPDF({ compress: true }),
      autoTable,
      qr,
      pack,
      meta,
    ).output("arraybuffer");
    if (pdf.byteLength > 4194304)
      return reply(413, { error: "Document exceeds 4 MiB." });
    // One non-exportable signing key per version. The registry binds the public key to the report ID.
    const pair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"],
    );
    const key = hex(await crypto.subtle.exportKey("raw", pair.publicKey));
    const signature = hex(
      await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        pair.privateKey,
        pdf,
      ),
    );
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const result = await fetch(url + "seal_inventory", {
      method: "POST",
      headers: {
        authorization: "Bearer " + service,
        apikey: service,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        payload: {
          id,
          user,
          reviewer: meta.reviewer,
          issued: meta.issued,
          digest: meta.digest,
          pdf: base64(new Uint8Array(pdf)),
          key,
          signature,
        },
      }),
    });
    if (!result.ok)
      return reply(409, {
        error:
          "The version could not be issued. Check its status and current inventory.",
      });
    return reply(200, await result.json());
  } catch {
    return reply(500, {
      error: "Could not issue the report. Refresh and try again.",
    });
  }
}
