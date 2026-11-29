// `pnpm dev` — run Django and Next.js together for local development.
//
//   Django   http://127.0.0.1:$API_PORT (default 8000), migrated on start
//   Next.js  http://localhost:$PORT     (default 3000), forwards /api to Django
//
// Open http://localhost:3000. Ctrl-C stops both.
// `pnpm dev:demo` is the same with sign-in switched off (local demos only).
import { spawn, spawnSync } from "node:child_process";
import { API_DIR, ROOT, loadRootEnv, resolvePython } from "./env.mjs";

loadRootEnv();
const python = resolvePython();
const webPort = process.env.PORT || "3000";
const apiPort = process.env.API_PORT || "8000";

// Defaults for a laptop. Anything set in .env or the shell wins.
const env = {
  ...process.env,
  DEBUG: process.env.DEBUG || "True",
  FRONTEND_URL: process.env.FRONTEND_URL || `http://localhost:${webPort}`,
  BASE_PATH: process.env.BASE_PATH || "/",
  // `pnpm dev:demo`: nobody signs in; everyone is the shared local demo account.
  ...(process.argv.includes("--demo") ? { LOCAL_DEMO_MODE: "True", DEBUG: "True" } : {}),
};

const migrate = spawnSync(python, ["manage.py", "migrate", "--noinput"], { cwd: API_DIR, env, stdio: "inherit" });
if (migrate.status !== 0) {
  console.error("\n[dev] Django migrations failed. Check DATABASE_URL in .env (blank uses a local SQLite file).");
  process.exit(migrate.status ?? 1);
}

const children = [];
let stopping = false;

function run(label, color, command, args, options) {
  const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
  const prefix = `\x1b[${color}m[${label}]\x1b[0m `;
  for (const stream of [child.stdout, child.stderr]) {
    let buffer = "";
    stream.on("data", (chunk) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) process.stdout.write(prefix + line + "\n");
    });
  }
  child.on("exit", (code, signal) => {
    if (!stopping) {
      console.error(`${prefix}exited (${signal ?? code}); stopping everything.`);
      stop(code ?? 1);
    }
  });
  children.push(child);
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) if (child.exitCode === null) child.kill("SIGTERM");
  setTimeout(() => process.exit(code), 1500).unref();
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

// Django listens on loopback only and is reached through the Next.js forwarding,
// so it can trust that proxy's X-Forwarded-Host (Google's redirect_uri and the
// session cookie then both use the browser's localhost:<PORT> origin).
run("api", "36", python, ["manage.py", "runserver", `127.0.0.1:${apiPort}`], {
  cwd: API_DIR,
  env: { ...env, USE_X_FORWARDED_HOST: process.env.USE_X_FORWARDED_HOST || "True" },
});
run("web", "35", "pnpm", ["--filter", "@workspace/permit-guide", "run", "dev"], {
  cwd: ROOT,
  env: { ...env, PORT: webPort, API_PROXY_URL: process.env.API_PROXY_URL || `http://127.0.0.1:${apiPort}` },
});

console.log(`[dev] Open http://localhost:${webPort} (API on http://127.0.0.1:${apiPort}, forwarded at /api).`);
