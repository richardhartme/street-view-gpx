import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwind from "tailwindcss"

// Keep the production bundle usable from a local folder, without a server.
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "classic-bundle",
      apply: "build",
      transformIndexHtml: {
        order: "post",
        handler: (html) =>
          html
            .replace('type="module" crossorigin', "defer")
            .replace('stylesheet" crossorigin', 'stylesheet"'),
      },
    },
  ],
  css: { postcss: { plugins: [tailwind({ content: ["./src/**/*.tsx"] })] } },
  build: {
    assetsInlineLimit: 80000,
    rollupOptions: { output: { format: "iife", inlineDynamicImports: true } },
  },
})
