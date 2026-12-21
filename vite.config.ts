import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/supabase/vite";
import { modulosPermissoesPlugin } from "./scripts/modulosInternos/vitePlugin";
import { VitePWA } from 'vite-plugin-pwa';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  optimizeDeps: {
    exclude: ["@ffmpeg/ffmpeg", "@ffmpeg/util"],
  },
  plugins: [
    react(),
    mcpPlugin(),
    modulosPermissoesPlugin(),
    VitePWA({
      registerType: 'autoUpdate', injectRegister: null, manifest: false,
      devOptions: { enabled: false },
      workbox: {
        globPatterns: ['**/*.{js,css,woff2}'], maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        navigateFallback: null,
        runtimeCaching: [{
          urlPattern: ({ request, url, sameOrigin }) => request.mode === 'navigate' && sameOrigin && url.pathname === '/separacao',
          handler: 'NetworkFirst', options: { cacheName: 'pilar-separacao-paginas', networkTimeoutSeconds: 4, matchOptions: { ignoreSearch: true } },
        }],
      },
    }),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, "index.html"),
        interfone: path.resolve(__dirname, "interfone.html"),
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
