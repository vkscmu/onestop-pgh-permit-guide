import path from "node:path";
import type { NextConfig } from "next";

// Replit serves this artifact at BASE_PATH ("/" today). Next wants "" for the root.
const basePath = (process.env.BASE_PATH ?? "/").replace(/\/+$/, "");
const workspaceRoot = path.resolve(import.meta.dirname, "../..");

const nextConfig: NextConfig = {
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@workspace/api-client-react", "@workspace/permit-workflows"],
  turbopack: { root: workspaceRoot },
  outputFileTracingRoot: workspaceRoot,
  // The Replit preview reaches the dev server through a proxied domain.
  allowedDevOrigins: ["*.replit.dev", "*.repl.co", "localhost", "127.0.0.1", ...(process.env.REPLIT_DEV_DOMAIN ? [process.env.REPLIT_DEV_DOMAIN] : [])],
  poweredByHeader: false,
  // Keep the preview looking like the published app.
  devIndicators: false,
};

export default nextConfig;
