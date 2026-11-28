// Shared helpers for the root `pnpm dev` and `pnpm test` commands.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { spawnSync } from "node:child_process";

export const ROOT = path.resolve(import.meta.dirname, "../..");
export const API_DIR = path.join(ROOT, "artifacts/api-server");

/**
 * Load the root .env into process.env. Variables already set in the shell win,
 * and blank entries (`OPENAI_API_KEY=`) mean "use the default", so they are
 * skipped. On Replit there is no root .env and this does nothing.
 */
export function loadRootEnv() {
  const file = path.join(ROOT, ".env");
  if (!existsSync(file)) return false;
  const parsed = parseEnv(readFileSync(file, "utf8"));
  for (const [key, value] of Object.entries(parsed)) {
    if (value !== "" && process.env[key] === undefined) process.env[key] = value;
  }
  return true;
}

/** $PYTHON, else the API's uv virtualenv, else python3/python on PATH. */
export function resolvePython() {
  if (process.env.PYTHON) return process.env.PYTHON;
  const venv = path.join(API_DIR, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  if (existsSync(venv)) return venv;
  for (const candidate of ["python3", "python"]) {
    if (spawnSync(candidate, ["--version"], { stdio: "ignore" }).status === 0) return candidate;
  }
  throw new Error("No Python found. Run `pnpm bootstrap` (needs uv) or set PYTHON to a Python 3.13 interpreter.");
}
