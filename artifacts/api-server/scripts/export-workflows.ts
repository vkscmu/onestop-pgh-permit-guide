// Writes the shared practice-workflow definitions for the Django API.
// The frontend imports @workspace/permit-workflows directly; the backend reads
// this generated JSON so it can run without Node. Run after editing that library:
//   pnpm --filter @workspace/api-server run workflows:export
// `--check` exits non-zero when the committed JSON is out of date.
import { readFileSync, writeFileSync } from "node:fs";
import { WORKFLOWS, WORKFLOW_IDS, sourceInventory } from "@workspace/permit-workflows";

const target = new URL("../apps/permits/data/workflows.json", import.meta.url);
const data = {
  note: "Generated from lib/permit-workflows. Do not edit by hand.",
  ids: WORKFLOW_IDS,
  workflows: WORKFLOWS,
  inventories: Object.fromEntries(WORKFLOW_IDS.map(id => [id, sourceInventory(id)])),
};
const text = JSON.stringify(data, null, 1) + "\n";
if (process.argv.includes("--check")) {
  let current = "";
  try { current = readFileSync(target, "utf8"); } catch { /* missing */ }
  if (current !== text) {
    console.error("apps/permits/data/workflows.json is out of date. Run: pnpm --filter @workspace/api-server run workflows:export");
    process.exit(1);
  }
  console.log("Workflow definitions are current.");
} else {
  writeFileSync(target, text);
  console.log("Wrote apps/permits/data/workflows.json");
}
