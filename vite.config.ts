import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vueJsx from "@vitejs/plugin-vue-jsx";
import { apiPlugin } from "./server/vite.ts";
import packageInfo from "./package.json" with { type: "json" };

export default defineConfig({
  plugins: [vue(), vueJsx(), apiPlugin()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  define: { __APP_VERSION__: JSON.stringify(packageInfo.version) },
  server: { host: true, port: 8888 },
  preview: { host: "0.0.0.0", port: 3000 },
  build: { outDir: "dist/client" },
});
