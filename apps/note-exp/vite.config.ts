import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "fs";
import { cpSync } from "fs";

export default defineConfig({
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        sidepanel: resolve(__dirname, "src/popup/sidepanel.html"),
        // Opened once after install (background.ts).
        welcome: resolve(__dirname, "src/popup/welcome.html"),
        background: resolve(__dirname, "src/background/background.ts"),
        content: resolve(__dirname, "src/content/content.ts"),
        injected: resolve(__dirname, "src/content/injected.ts"),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          // All entry scripts go to root for Chrome extension compatibility
          if (chunkInfo.name === "background") {
            return "background.js";
          }
          if (chunkInfo.name === "content") {
            return "content.js";
          }
          if (chunkInfo.name === "injected") {
            return "injected.js";
          }
          if (chunkInfo.name === "welcome") {
            return "welcome.js";
          }
          // Side panel script goes to root (sidepanel.html is also at root)
          return "sidepanel.js";
        },
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: (assetInfo) => {
          // Ensure sidepanel.html goes to root of dist
          if (assetInfo.name && assetInfo.name.endsWith("sidepanel.html")) {
            return "sidepanel.html";
          }
          return "assets/[name]-[hash][extname]";
        },
      },
    },
    // Disable code splitting for extension scripts
    cssCodeSplit: false,
  },
  plugins: [
    // React only powers the side panel UI; the content/injected/background entries
    // are plain TS and are unaffected by this plugin.
    react(),
    {
      name: "copy-manifest",
      closeBundle() {
        // Copy manifest.json
        copyFileSync("manifest.json", "dist/manifest.json");
        // Copy icons directory if it exists
        if (existsSync("icons")) {
          if (!existsSync("dist/icons")) {
            mkdirSync("dist/icons", { recursive: true });
          }
          cpSync("icons", "dist/icons", { recursive: true });
        }
        // Copy _locales so __MSG_*__ placeholders in manifest.json resolve;
        // Chrome rejects the package if default_locale is set but _locales is missing
        if (existsSync("_locales")) {
          cpSync("_locales", "dist/_locales", { recursive: true });
        }
        // Move the HTML pages from their nested location to the root
        for (const page of ["sidepanel.html", "welcome.html"]) {
          const nestedHtml = `dist/src/popup/${page}`;
          if (existsSync(nestedHtml)) copyFileSync(nestedHtml, `dist/${page}`);
        }
        // Clean up nested directory structure
        try {
          rmSync("dist/src", { recursive: true, force: true });
        } catch (e) {
          // Ignore errors if directory doesn't exist or can't be removed
        }
      },
    },
  ],
});
