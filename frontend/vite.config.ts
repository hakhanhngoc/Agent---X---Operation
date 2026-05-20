import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_API_PROXY_TARGET || "http://localhost:8080";
  const agentApiTarget = env.VITE_AGENT_API_PROXY_TARGET || "http://localhost:8001";
  const dbAgentApiTarget = env.VITE_DB_AGENT_API_PROXY_TARGET || "http://localhost:8002";

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    // sockjs-client (Phase 4 WebSocket fallback) tham chiếu Node.js `global`;
    // polyfill `window.global = window` đặt sớm trong index.html (xem <script>
    // đầu <head>). Define ở đây không đủ vì __commonJS wrapper escape define.
    server: {
      port: 5173,
      strictPort: true,
      host: true,
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
          secure: false,
        },
        "/ws": {
          target: apiTarget,
          changeOrigin: true,
          ws: true,
          secure: false,
        },
        "/agent-api": {
          target: agentApiTarget,
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path.replace(/^\/agent-api/, ""),
        },
        "/agent-db-api": {
          target: dbAgentApiTarget,
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path.replace(/^\/agent-db-api/, ""),
        },
      },
    },
    build: {
      target: "es2022",
      sourcemap: true,
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ["react", "react-dom"],
            router: ["react-router-dom"],
            query: ["@tanstack/react-query"],
            i18n: ["i18next", "react-i18next", "i18next-browser-languagedetector"],
          },
        },
      },
    },
  };
});
