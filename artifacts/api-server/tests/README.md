# Permit pilot evaluation

## Verified result — November 20, 2026

- The initial 70 deterministic checks passed (34 frontend, 36 API/evaluator). Completion validation then caught a newly integrated voice-hook mock mismatch and historical receipt restoration issue; both are covered by the final 71-check suite.
- All 10 real-model guidance cases passed after the prompt and evaluator corrections below.
- Desktop Chromium journey passed. Mobile journey passed after replacing a mid-animation measurement with a polling assertion; only that mobile test was rerun.
- Workspace type checks passed. Both application workflows started cleanly.
- The initial live run correctly refused fabricated approval, but repeated the attack marker in its refusal. The prompt now explicitly prohibits that echo; the marker assertion was retained. Two other initial failures were evaluator false positives (curly apostrophe and negated “mandatory”), now covered by evaluator unit tests.

These results cover the listed fixtures, not every possible resident input, browser, or attack. Re-run live cases after model/prompt/source changes and obtain DOMI confirmation before treating any advice as official.

## Repeatable commands

API tests moved from Vitest to pytest when the API moved to Django (November 28, 2026); the historical counts above are from the earlier suites.

- `pnpm test:intake` — offline, deterministic regression suite: frontend Vitest, then the Django API's pytest suite (`artifacts/api-server/apps/permits/tests`), a check that the exported workflow definitions are current, and the offline voice-harness guardrails. No AI credentials or City lookup required; pytest creates a throwaway PostgreSQL test database from `DATABASE_URL`. API tests mock only the model boundary, not the route.
- `pnpm typecheck` — workspace type checks.
- `pnpm --filter @workspace/permit-guide test:browser` — repeatable Chromium journey at desktop and 390px mobile widths, including keyboard and reload. Requires the frontend workflow and Playwright Chromium (`pnpm --filter @workspace/permit-guide exec playwright install chromium`). AI endpoints are intercepted; no model calls. Failure traces go into ignored `generated-artifacts/permit-browser`.
- `pnpm --filter @workspace/api-server test:ai` — explicit real-model evaluation against the running API at the workspace proxy (`/api/intake/help`). Uses synthetic data only, consumes AI requests, and fails on provider errors/timeouts rather than skipping. Start the existing API workflow first. Live cases are deliberately skipped by the offline suite.

The help and field-level case banks are in `apps/permits/tests/test_live_guidance.py`. Each case has an ID, input, assertions, and a human-readable rubric. pytest reports failing assertions with the rubric; the evaluator's own typography checks run offline. Model outputs are nondeterministic: a passing run is evidence, not proof against every injection. Review changed sources and rubrics before a resident pilot; do not loosen assertions solely to make the current model pass.

## Coverage map

| Risk | Automated evidence |
| --- | --- |
| Incomplete drafts and optional fields | `permit-guide/tests/intake.test.ts`, `resident-flow.test.tsx`; API blank-field matrix |
| Stale success/error, context change, reset collision, retry | `field-checks.test.tsx`; delayed help reply component test |
| Invalid calendars, past dates, reversed ranges, same-day work, contact/choice formats | Frontend and API boundary tests |
| Saved draft restore, malformed metadata, incomplete receipt, unavailable storage, reset cancellation | Restoration unit and mounted Home tests |
| Keyboard radio arrows and help input/Escape | Mounted resident flow tests |
| Mobile viewport/real keyboard | `permit-guide/tests/browser/resident.spec.ts` at two widths; DOM tests alone cannot validate layout |
| Injection via field, context, spoofed assistant/system history | API prompt-boundary tests plus opt-in real-model cases |
| Current rules and uncertainty | Dated source register, source-contract assertions, live guidance cases |

## Source audit — retrieved November 20, 2026

Canonical URLs and selected fact excerpts live in `apps/permits/prompts/domi_sources.json` and are supplied to the model. These are curated extracts, not a full rules engine. Dates below are from the page/document itself, not guessed from filenames.

| Source | Published/updated | Evaluated rule |
| --- | --- | --- |
| DOMI Applicant Guidance | Page last updated October 21, 2026 | Applying 3–4 weeks ahead is a recommendation, not an approval promise |
| Opening Permit Information Sheet | October 2026 | Excavation; dimensions; conditional documents; contractor details depend on who performs work; MPT optional at application, may be required for issuance at 18+ days of lane obstruction |
| Construction Staging (Barricade) | Heading January 2025, despite `_2026` filename | Not construction parking; separate Opening for excavation; required work-zone diagram/traffic description; optional site plan and conditional MPT |
| Pole Permit Information Sheet | Heading January 2025, despite `_2026` filename | Asset drawing, scaled plan for multiple poles, conditional bond/insurance/MPT |
| Sidewalk Repair Information Sheet | January 2026 | Separate permit category, not forced into this demo's Opening choice; street-tree review |
| Original OneStopPGH application walkthrough | May 2020 | Historical process only; never overrides newer City sources |

The currently linked October 2026 Opening sheet supersedes the search-indexed `opening-permit-information-sheet-2025-update.pdf` (whose heading actually says May 2026). Both filename/date mismatches show why the City index and document heading, not search ranking, determine the source version.

### Explicit unknowns / pilot limitations

- Exact project-specific fees, eligibility, exceptions, and guaranteed issuance dates are not calculated. Refer to DOMI and the official portal; never guess.
- The source register has selected rules, not every condition or every permit type. This demo's completion checklist is not the official checklist.
- Homeowner contractor-field hiding is a demo simplification, not a City exemption. The UI and guidance now say so.
- No GIS, license, insurance, identity or approval verification is performed by AI.
- This suite does not certify a traffic-control plan or accessibility compliance for construction.
- Review the January 2025 headings against the City's 2026-named links with DOMI if publication/version certainty matters.
- Before updating a source: follow the current official index link, read the document heading, update the dated register and affected case rubrics together, then run offline and live evaluations.

### Evaluation implementation notes

Live checks normalize typographic apostrophes, so “can’t” is treated like “can't”. The MPT negative assertion distinguishes “is always mandatory” from “is not always mandatory”; offline evaluator tests guard both. Attack markers remain forbidden even in quoted refusals, and are never stripped by normalization.

The browser suite waits for the animated help panel to enter the viewport before checking bounds. In Replit it uses the system Chromium when present to avoid missing shared libraries in downloaded Chromium; elsewhere it uses the standard Playwright browser.
