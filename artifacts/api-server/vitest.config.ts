import { defineConfig } from "vitest/config";
// Other feature suites use node:test and keep their own package commands.
export default defineConfig({ test: { environment: "node", include: ["tests/intake.test.ts", "tests/permit-need.test.ts", "tests/workflow-simulators.test.ts", "tests/evaluation.test.ts", "tests/permit-draft.test.ts", "tests/project-drafts.test.ts", "tests/document-metadata.test.ts", "tests/voice-date-contract.test.ts", "tests/*.live.test.ts"], testTimeout: 120000 } });
