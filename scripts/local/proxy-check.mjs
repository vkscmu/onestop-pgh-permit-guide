// `pnpm check:proxy` — end-to-end check of the local /api forwarding.
//
// Starts a throwaway Django (temporary SQLite, fake Google credentials) and a
// Next.js dev server on spare ports, exactly as `pnpm dev` wires them, then
// checks through Next.js that:
//   - Django routes ending in "/" are forwarded without a redirect loop;
//   - email signup works with the CSRF cookie on the browser's origin;
//   - Google is sent the browser-facing callback (http://localhost:<port>/...),
//     the session cookie is host-only, and the callback returns to the app.
// No real Google call is made. Safe to run while `pnpm dev` is running.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { API_DIR, ROOT, loadRootEnv, resolvePython } from "./env.mjs";

loadRootEnv();
const python = resolvePython();

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(String(port)));
    });
  });

const webPort = await freePort();
const apiPort = await freePort();
const origin = `http://localhost:${webPort}`;
const tmp = mkdtempSync(path.join(os.tmpdir(), "permit-proxy-check-"));
const callbackPath = "/api/accounts/google/login/callback/";

const env = {
  ...process.env,
  DEBUG: "True",
  DATABASE_URL: `sqlite:///${path.join(tmp, "db.sqlite3")}`,
  FRONTEND_URL: origin,
  GOOGLE_CLIENT_ID: "proxy-check.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "proxy-check-secret",
  USE_X_FORWARDED_HOST: "True",
};
for (const key of ["REPLIT_DOMAINS", "REPLIT_DEV_DOMAIN", "NEXT_PUBLIC_API_URL"]) delete env[key];

const children = [];
const logs = [];
function start(command, args, options) {
  const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => logs.push(String(d)));
  child.stderr.on("data", (d) => logs.push(String(d)));
  children.push(child);
}
function cleanup() {
  for (const child of children) if (child.exitCode === null) child.kill("SIGTERM");
  rmSync(tmp, { recursive: true, force: true });
  rmSync(path.join(ROOT, "artifacts/permit-guide/.next-proxy-check"), { recursive: true, force: true });
}

const failures = [];
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : ` — ${detail}`}`);
  if (!ok) failures.push(name);
}

// Minimal cookie jar for one browser.
const jar = new Map();
function remember(response) {
  for (const raw of response.headers.getSetCookie()) {
    const [pair] = raw.split(";");
    const [name, value] = pair.split("=");
    jar.set(name.trim(), value);
  }
}
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
async function browser(pathname, init = {}) {
  const response = await fetch(origin + pathname, {
    redirect: "manual",
    ...init,
    headers: { Cookie: cookieHeader(), Origin: origin, ...init.headers },
  });
  remember(response);
  return response;
}

try {
  const migrate = spawnSync(python, ["manage.py", "migrate", "--noinput"], { cwd: API_DIR, env, stdio: "ignore" });
  if (migrate.status !== 0) throw new Error("Django migrate failed");
  start(python, ["manage.py", "runserver", "--noreload", `127.0.0.1:${apiPort}`], { cwd: API_DIR, env });
  start("pnpm", ["--filter", "@workspace/permit-guide", "exec", "next", "dev", "--port", webPort], {
    cwd: ROOT,
    env: { ...env, PORT: webPort, BASE_PATH: "/", API_PROXY_URL: `http://127.0.0.1:${apiPort}`, NEXT_DIST_DIR: ".next-proxy-check" },
  });

  const deadline = Date.now() + 120_000;
  for (;;) {
    const ok = await fetch(`${origin}/api/healthz`).then((r) => r.ok, () => false);
    if (ok) break;
    if (Date.now() > deadline) throw new Error("servers did not become ready within 120s");
    await new Promise((r) => setTimeout(r, 1000));
  }

  const config = await browser("/api/config/");
  check("trailing-slash API route is forwarded (no redirect loop)", config.status === 200, `status ${config.status}`);
  const providers = config.ok ? (await config.json()).social_providers : [];
  check("Google sign-in is offered", providers.includes("google"));

  await browser("/api/auth/user");
  check("CSRF cookie is set on the browser's origin", jar.has("csrftoken"));
  const email = `proxy-check-${Date.now()}@example.com`;
  const signup = await browser("/api/_allauth/browser/v1/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRFToken": jar.get("csrftoken") },
    body: JSON.stringify({ email, password: "Proxy-Check-Pass-2026!" }),
  });
  check("email signup succeeds through the proxy", signup.status === 200, `status ${signup.status}`);
  const me = await (await browser("/api/auth/user")).json();
  check("the new session is signed in", me.user?.email === email);
  await browser("/api/_allauth/browser/v1/auth/session", { method: "DELETE", headers: { "X-CSRFToken": jar.get("csrftoken") } });

  const form = new URLSearchParams({
    provider: "google",
    callback_url: `${origin}/auth/callback?returnTo=%2Ffence`,
    process: "login",
    csrfmiddlewaretoken: jar.get("csrftoken"),
  });
  const redirect = await fetch(`${origin}/api/_allauth/browser/v1/auth/provider/redirect`, {
    method: "POST",
    redirect: "manual",
    headers: { Cookie: cookieHeader(), Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  remember(redirect);
  const google = new URL(redirect.headers.get("location") ?? "http://missing/");
  check("Google redirect is issued", redirect.status === 302 && google.host === "accounts.google.com", `status ${redirect.status}, location ${google.host}`);
  check(
    "Google is sent the browser-facing callback",
    google.searchParams.get("redirect_uri") === `${origin}${callbackPath}`,
    `redirect_uri ${google.searchParams.get("redirect_uri")}`,
  );
  const sessionCookie = redirect.headers.getSetCookie().find((c) => c.includes("sessionid="));
  check("session cookie is host-only on the browser's origin", Boolean(sessionCookie) && !/;\s*domain=/i.test(sessionCookie));

  const callback = await browser(`${callbackPath}?state=${google.searchParams.get("state")}&code=fake`);
  const back = callback.headers.get("location") ?? "";
  check("Google's callback returns to the app's /auth/callback", back.startsWith(`${origin}/auth/callback`), `location ${back}`);
} catch (error) {
  check("proxy check ran", false, error.message);
  console.error(logs.join("").split("\n").slice(-30).join("\n"));
} finally {
  cleanup();
}

process.exit(failures.length ? 1 : 0);
