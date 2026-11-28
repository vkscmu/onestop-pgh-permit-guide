import path from "node:path";
import type { NextConfig } from "next";

// Replit serves this artifact at BASE_PATH ("/" today). Next wants "" for the root.
const basePath = (process.env.BASE_PATH ?? "/").replace(/\/+$/, "");
const workspaceRoot = path.resolve(import.meta.dirname, "../..");

// Local development (`pnpm dev` at the repo root) runs Django on its own port.
// Forwarding /api (permit API, allauth, admin and its static files) keeps the
// browser on one origin, exactly as on Replit, so cookies and CSRF behave the
// same. Unset on Replit, where the platform routes /api to Django directly.
const apiProxy = process.env.API_PROXY_URL?.replace(/\/+$/, "");
const proxyConfig: Partial<NextConfig> = apiProxy
  ? {
      // Django routes end in "/"; Next would otherwise redirect them away.
      skipTrailingSlashRedirect: true,
      async rewrites() {
        return {
          // `:path*` drops a trailing slash, so keep it with its own rule.
          beforeFiles: [
            { source: "/api/:path*/", destination: `${apiProxy}/api/:path*/`, basePath: false },
            { source: "/api/:path*", destination: `${apiProxy}/api/:path*`, basePath: false },
          ],
          afterFiles: [],
          fallback: [],
        };
      },
    }
  : {};

const nextConfig: NextConfig = {
  ...proxyConfig,
  // `pnpm check:proxy` runs its own dev server beside a running `pnpm dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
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
