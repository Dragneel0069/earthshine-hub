import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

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
    mode === "development" && componentTagger(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.png"],
      manifest: {
        name: "ZeroGraph - Carbon Emissions Tracking",
        short_name: "ZeroGraph",
        description: "Calculate and report emissions across Scopes 1, 2 and 3",
        theme_color: "#059669",
        background_color: "#0a0a0a",
        display: "standalone",
        orientation: "portrait-primary",
        scope: "/",
        start_url: "/",
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        categories: ["business", "productivity", "utilities"],
        shortcuts: [
          {
            name: "Dashboard",
            short_name: "Dashboard",
            url: "/dashboard",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }],
          },
          {
            name: "Calculator",
            short_name: "Calculator",
            url: "/calculator",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }],
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5 MiB
        globIgnores: ["**/og-image.png", "vision/**", "**/pdf.worker*.mjs"],
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff2}"],
        navigateFallbackDenylist: [/^\/handoff\//, /\.(?:pdf|csv|zip)$/],
      },
    }),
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
