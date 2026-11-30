// @ts-check
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import afterPaintDirective from "./integrations/afterpaint.mjs";
import { guideLastmod } from "./integrations/guide-dates.mjs";
import llms from "./integrations/llms.mjs";
import serviceWorker from "./integrations/service-worker.mjs";
import { inSitemap } from "./src/data/sitemap-config.ts";

export default defineConfig({
  site: "https://leavemaxxing.com",
  trailingSlash: "always",
  build: { format: "directory" },
  integrations: [
    react(),
    afterPaintDirective(),
    sitemap({
      filter: inSitemap,
      serialize(item) {
        const guideDate = guideLastmod(item.url);
        if (guideDate) item.lastmod = guideDate;
        return item;
      },
    }),
    serviceWorker(),
    llms(),
  ],
  vite: {
    plugins: [tailwindcss()],
    worker: { format: "es" },
  },
});
