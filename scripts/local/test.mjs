// `pnpm test` — every offline suite, backend and frontend, in one run.
// Paid or networked checks (live AI, live voice, live county GIS) stay opt-in;
// see CLAUDE.md. Pass --bail to stop at the first failing suite.
import { spawnSync } from "node:child_process";
import { API_DIR, ROOT, loadRootEnv, resolvePython } from "./env.mjs";

loadRootEnv();
const python = resolvePython();
const bail = process.argv.includes("--bail");
if (!/^postgres(ql)?:/.test(process.env.DATABASE_URL ?? "")) {
  console.warn("[test] DATABASE_URL is not PostgreSQL. The concurrency tests (voice capacity, upload limits, first project) need PostgreSQL and will fail on SQLite.");
}

const suites = [
  ["Workflow export is current", "pnpm", ["--filter", "@workspace/api-server", "run", "workflows:check"], ROOT],
  ["API (pytest: permits, accounts, realtime, county lookup)", python, ["-m", "pytest", "-q"], API_DIR],
  ["Voice harness guardrails (node:test)", "node", ["--test", "tests/voice-agent-date-smoke.test.mjs"], API_DIR],
  ["Frontend (Vitest)", "pnpm", ["--filter", "@workspace/permit-guide", "run", "test"], ROOT],
];

const results = [];
for (const [name, command, args, cwd] of suites) {
  console.log(`\n=== ${name} ===`);
  const { status } = spawnSync(command, args, { cwd, stdio: "inherit", env: process.env });
  results.push([name, status === 0]);
  if (status !== 0 && bail) break;
}

console.log("\n=== Summary ===");
for (const [name, ok] of results) console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
const failed = results.some(([, ok]) => !ok) || results.length < suites.length;
process.exit(failed ? 1 : 0);
