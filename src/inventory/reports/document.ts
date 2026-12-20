import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import qr from "qrcode-generator";
import { render } from "../../../supabase/functions/issue-inventory/render.ts";
import { type Pack } from "../../../supabase/functions/issue-inventory/core.ts";
import { example } from "./draft";
import type { Summary } from "../model";
export function samplePack(s: Summary, previous: Summary): Pack {
  const { rows, profile } = example(s);
  return {
    org: profile.legal,
    profile,
    year: s.year,
    rows,
    baseline: previous.rows.length
      ? previous.byScope.map((n) => n / 1000)
      : null,
  };
}
export function documentPdf(pack: Pack, demo = false) {
  return render(
    new jsPDF({ compress: true }),
    autoTable,
    qr,
    pack,
    undefined,
    demo,
  );
}
