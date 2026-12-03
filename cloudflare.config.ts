import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "sage-waifu-arena-halo",
    compatibilityDate: "2026-12-02",
    observability: { enabled: true },
  },
});
