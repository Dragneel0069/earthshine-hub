import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Self-host the OCR engine, worker and recognition data. Bills stay on the device.
const vision: Record<string, string> = {
  "worker.js": "node_modules/tesseract.js/dist/worker.min.js",
  "engine.js": "node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js",
  "eng.traineddata.gz":
    "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
};

export default defineConfig(({ mode }) => ({
  optimizeDeps: { entries: ["index.html"] },
  server: {
    host: "::",
    port: 5173,
  },
  plugins: [
    react(),
    {
      name: "local-invoice-ocr",
      generateBundle() {
        for (const [fileName, file] of Object.entries(vision))
          this.emitFile({
            type: "asset",
            fileName: "vision/" + fileName,
            source: readFileSync(file),
          });
      },
      configureServer(server) {
        server.middlewares.use("/vision", (req, res, next) => {
          const file = vision[req.url?.slice(1) || ""];
          if (typeof file !== "string") return next();
          res.setHeader(
            "Content-type",
            file.endsWith(".js")
              ? "application/javascript"
              : "application/octet-stream",
          );
          res.end(readFileSync(file));
        });
      },
    } satisfies Plugin,
  ].filter(Boolean),
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          account: ["@supabase/supabase-js", "@tanstack/react-query"],
          documents: ["jspdf", "jspdf-autotable"],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom"],
  },
}));
