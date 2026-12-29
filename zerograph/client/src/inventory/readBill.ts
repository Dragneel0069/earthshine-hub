import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { unzipSync } from "fflate";
import readXlsxFile from "read-excel-file";
import { extractBill } from "./recognition";

export async function sheet(file: File) {
  if (file.size > 1_000_000) throw Error("Use a workbook under 1 MB.");
  const data = await file.arrayBuffer();
  let total = 0;
  const files = unzipSync(new Uint8Array(data), {
    filter: (entry) => {
      total += entry.originalSize;
      if (total > 8_000_000 || entry.originalSize > 5_000_000)
        throw Error("This workbook is too large. Save just the activity rows.");
      return entry.name === "xl/worksheets/sheet1.xml";
    },
  });
  const xml = new TextDecoder().decode(files["xl/worksheets/sheet1.xml"]);
  if (/<f[ />]/.test(xml))
    throw Error("Paste formula results as values before importing.");
  if (
    (xml.match(/<row\b/g) || []).length > 501 ||
    /<c [^>]*r="[A-Z]{3,}\d+"/.test(xml)
  )
    throw Error("Use the six template columns and up to 500 rows.");
  const values = await readXlsxFile(data, { sheet: 1 });
  return values.map((row) =>
    Array.from({ length: Math.max(6, row.length) }, (_, i) => {
      const v = row[i];
      return v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "");
    }),
  );
}
async function recognize(input: File | HTMLCanvasElement) {
  const { createWorker, OEM } = await import("tesseract.js");
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    corePath: "/vision/engine.js",
    workerPath: "/vision/worker.js",
    langPath: "/vision",
    workerBlobURL: false,
  });
  try {
    return (await worker.recognize(input)).data.text;
  } finally {
    await worker.terminate();
  }
}
export async function readBill(file: File) {
  if (file.size > 8_000_000) throw Error("Use a bill up to 8 MB.");
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = workerSrc;
    const doc = await pdf.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
      maxImageSize: 12000000,
    }).promise;
    try {
      let text = "";
      for (let n = 1; n <= Math.min(4, doc.numPages); n++) {
        const page = await doc.getPage(n);
        const content = await page.getTextContent();
        text +=
          content.items
            .map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : " ") : ""))
            .join("") + "\n";
      }
      if (extractBill(text).length) return text;
      const page = await doc.getPage(1);
      const vp = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(3, 2300 / Math.max(vp.width, vp.height)),
      });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      return await recognize(canvas);
    } finally {
      await doc.destroy();
    }
  }
  if (!/^image\/(png|jpeg)$/.test(file.type))
    throw Error("Choose a PDF, PNG or JPEG bill.");
  const bitmap = await createImageBitmap(file);
  const pixels = bitmap.width * bitmap.height;
  bitmap.close();
  if (pixels > 20000000)
    throw Error("Use a smaller image, up to 20 megapixels.");
  return recognize(file);
}
