import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { offlineApp } from "./offline/plugin.js";
import vuetify, { transformAssetUrls } from "vite-plugin-vuetify";

export default defineConfig({
  plugins: [
    vue({ template: { transformAssetUrls } }),
    // Imports only the Vuetify components that are actually used
    vuetify({ autoImport: true }),
    // The built app opens without a connection too
    offlineApp(),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 8080,
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        ws: true,
        changeOrigin: true,
      },
    },
  },
  build: {
    // Express serves the built app from server/public
    outDir: "../server/public",
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
  test: {
    // Unit tests (npm test); no browser needed
    include: ["src/**/*.test.js"],
    environment: "node",
    // Vuetify's components import .css files, which Node can't load itself
    server: { deps: { inline: ["vuetify"] } },
  },
  optimizeDeps: {
    // Vuetify 4 upgrade guide: keeps overlay stacking working in dev mode
    include: [
      "vuetify/components/VOverlay",
      "vuetify/components/VDialog",
      "vuetify/components/VMenu",
      "vuetify/components/VSelect",
      "vuetify/components/VTooltip",
    ],
  },
});
