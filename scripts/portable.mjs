// Generate a single-file, browser-only inventory for local demos.
// No service worker, CDN, shipping of project credentials or external account calls.
import { build } from "vite";
import react from "@vitejs/plugin-react-swc";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const mark =
  "data:image/svg+xml;base64," +
  (await readFile("public/mark.svg")).toString("base64");
const result = await build({
  configFile: false,
  envDir: false,
  publicDir: false,
  base: "./",
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(""),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(""),
    "import.meta.env.VITE_SUPABASE_PROJECT_ID": JSON.stringify(""),
  },
  resolve: { alias: { "@": path.resolve("src") } },
  plugins: [
    {
      name: "portable-navigation",
      enforce: "pre",
      transform(code, id) {
        if (id.endsWith("/src/App.tsx"))
          return code.replaceAll("BrowserRouter", "HashRouter");
      },
    },
    react(),
  ],
  build: {
    target: "es2022",
    write: false,
    cssCodeSplit: false,
    assetsInlineLimit: 40_000_000,
    rollupOptions: {
      input: path.resolve("src/main.tsx"),
      output: { inlineDynamicImports: true },
    },
    chunkSizeWarningLimit: 6000,
  },
});
const js = result.output.find((x) => x.type === "chunk" && x.isEntry);
const style = result.output.find(
  (x) => x.type === "asset" && x.fileName.endsWith(".css"),
);
if (!js || !style || result.output.length !== 2)
  throw Error("Expected exactly one script and stylesheet.");
const code = js.code
  .replaceAll("/mark.svg", mark)
  .replace(/<\/script/gi, "<\\/script");
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; object-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>ZeroGraph | Local edition</title>
<link rel="icon" href="${mark}">
<style>${style.source}</style></head>
<body><div id="root"></div><script type="module">${code}</script></body></html>`;
await mkdir("portable", { recursive: true });
await writeFile("portable/ZeroGraph.html", html);
console.log("Local app saved to portable/ZeroGraph.html");
