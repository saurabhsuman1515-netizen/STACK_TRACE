/// <reference types="vitest" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";

export default defineConfig(({ mode }) => {
  const key = loadEnv(mode, process.cwd(), "").VITE_SUPABASE_ANON_KEY;
  if (key?.startsWith("sb_secret_")) {
    throw new Error("VITE_SUPABASE_ANON_KEY must be a public anon/publishable key, never a secret key.");
  }
  const payload = key?.split(".")[1];
  if (payload) {
    try {
      const claims = JSON.parse(Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
      if (claims.role === "service_role") {
        throw new Error("VITE_SUPABASE_ANON_KEY must be a public anon key, never a service_role key.");
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("service_role")) throw error;
    }
  }

  return {
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    plugins: [
      react(),
      VitePWA({
        registerType: "prompt", // we show an "update available" toast instead of silently reloading
        includeAssets: ["icons/favicon.svg", "icons/icon-192.png", "icons/icon-512.png"],
        manifest: false, // we ship public/manifest.webmanifest ourselves
        workbox: {
          globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
          globIgnores: ["**/analytics-*.js", "**/charts-*.js", "**/graph-*.js", "**/KnowledgeGraph-*.js", "**/supabase-*.js"],
          navigateFallback: "/index.html",
          navigateFallbackDenylist: [/^\/api\//],
          // Keep the app shell cached without downloading large Supabase, chart, or graph bundles up front.
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.hostname.endsWith(".supabase.co"),
              handler: "NetworkOnly",
            },
            {
              urlPattern: ({ url }) => url.origin === "https://fonts.googleapis.com" || url.origin === "https://fonts.gstatic.com",
              handler: "StaleWhileRevalidate",
              options: { cacheName: "stacktrace-fonts" },
            },
          ],
        },
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            react: ["react", "react-dom", "react-router-dom"],
            graph: ["reactflow"],
            motion: ["framer-motion"],
            supabase: ["@supabase/supabase-js"],
          },
        },
      },
    },
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: ["src/test/setup.ts"],
      css: false,
      exclude: ["e2e/**", "**/node_modules/**", "**/dist/**"],
    },
  };
});
