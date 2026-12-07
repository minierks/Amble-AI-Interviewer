import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const certPath = env.VITE_HTTPS_CERT;
  const keyPath = env.VITE_HTTPS_KEY;
  const proxyTarget = env.API_PROXY_TARGET || "http://127.0.0.1:5000";
  const devPort = Number(env.DEV_SERVER_PORT || 5173);

  if (Boolean(certPath) !== Boolean(keyPath)) {
    throw new Error("Set both VITE_HTTPS_CERT and VITE_HTTPS_KEY to enable HTTPS for phone testing.");
  }
  if (mode === "production") {
    let apiUrl;
    try {
      apiUrl = new URL(env.VITE_API_URL);
    } catch {
      throw new Error("Set VITE_API_URL to the deployed HTTPS API URL, including /api.");
    }
    if (apiUrl.protocol !== "https:") {
      throw new Error("VITE_API_URL must use HTTPS in production.");
    }
    if (apiUrl.pathname.replace(/\/$/, "") !== "/api" || apiUrl.search || apiUrl.hash) {
      throw new Error("VITE_API_URL must end in /api and must not include a query or fragment.");
    }
    for (const key of ["VITE_CLIENT_URL", "VITE_SERVER_URL"]) {
      if (!env[key]) continue;
      try {
        const url = new URL(env[key]);
        if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
          throw new Error();
        }
      } catch {
        throw new Error(`${key} must be a valid HTTPS URL in production.`);
      }
    }
  }
  if (!Number.isInteger(devPort) || devPort < 1 || devPort > 65535) {
    throw new Error("DEV_SERVER_PORT must be a valid TCP port.");
  }
  if (env.VITE_ICE_SERVERS) {
    let iceServers;
    try {
      iceServers = JSON.parse(env.VITE_ICE_SERVERS);
    } catch {
      throw new Error("VITE_ICE_SERVERS must be a valid JSON array.");
    }
    if (
      !Array.isArray(iceServers) ||
      iceServers.length === 0 ||
      iceServers.some((server) =>
        !server ||
        !(typeof server.urls === "string" || Array.isArray(server.urls)) ||
        (Array.isArray(server.urls) && (server.urls.length === 0 || server.urls.some((url) => typeof url !== "string")))
      )
    ) {
      throw new Error("VITE_ICE_SERVERS must be a non-empty array of ICE server objects with urls.");
    }
    if (mode === "production" && !iceServers.some((server) => {
      const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
      return urls.some((url) => typeof url === "string" && /^turns?:/i.test(url));
    })) {
      throw new Error("Production VITE_ICE_SERVERS must include a TURN/TURNS server for cross-network calls.");
    }
    if (mode === "production" && !iceServers.some((server) => {
      const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
      return urls.some((url) => typeof url === "string" && /^stuns?:/i.test(url));
    })) {
      throw new Error("Production VITE_ICE_SERVERS must include a STUN/STUNS server.");
    }
  } else if (mode === "production") {
    throw new Error("Set VITE_ICE_SERVERS to include STUN and TURN servers before building for production.");
  }

  const https = certPath && keyPath
    ? { cert: readFileSync(certPath), key: readFileSync(keyPath) }
    : undefined;

  return {
    plugins: [react()],
    server: {
      port: devPort,
      allowedHosts: true,
      host: "0.0.0.0",
      https,
      proxy: {
        "/api": {
          target: proxyTarget,
          changeOrigin: true,
        },
        "/socket.io": {
          target: proxyTarget,
          ws: true,
        },
      },
    },
  };
});
