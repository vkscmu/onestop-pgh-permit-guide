import type { Metadata } from "next";
import { WORKFLOWS, WORKFLOW_IDS } from "@workspace/permit-workflows";

type Meta = { title: string; description: string };

const EZ_BUILDING: Meta = { title: "OneStopPGH EZ Building · Proof of concept", description: "Prepare a generic building permit practice draft with project-specific questions. No eligibility verification, City submission or payment." };
const SIGN_IN: Meta = { title: "OneStopPGH Permit Practice · Sign in", description: "Sign in to keep practice permit drafts and files private to you across devices. Not a City of Pittsburgh account." };

export const ROUTE_META: Record<string, Meta> = {
  "/": { title: "OneStopPGH Permit Practice · Choose a simulator", description: "Practice Pittsburgh EZ Building, right-of-way, EZ Mechanical and EZ Electrical permit questions before using the official City portal. Not affiliated with the City; nothing is submitted or paid." },
  "/ez-building": EZ_BUILDING,
  "/fence": EZ_BUILDING,
  "/right-of-way": { title: "OneStopPGH Right-of-Way Guide · Proof of concept", description: "Draft a Pittsburgh right-of-way request with contextual guidance. Not an official City application." },
  "/ez-mechanical": { title: "OneStopPGH EZ Mechanical Simulator · Proof of concept", description: "Practice the captured EZ Mechanical permit questions: eligibility, work scope and license selection. Never filed or paid." },
  "/ez-electrical": { title: "OneStopPGH EZ Electrical Simulator · Proof of concept", description: "Practice the captured EZ Electrical permit questions, including SPID and self-performance. Never filed or paid." },
  "/do-i-need-a-permit": { title: "OneStopPGH · Do I need a permit? Practice guide", description: "Describe your planned work, typed or by voice, and get practice guidance on which simulator fits. Not a City determination or official eligibility decision." },
  "/auth/login": SIGN_IN,
  "/auth/callback": SIGN_IN,
  "/auth/signup": { title: "OneStopPGH Permit Practice · Create an account", description: "Create a practice account to keep permit drafts and files private to you across devices. Not a City of Pittsburgh account." },
  "/operator/voice": { title: "OneStopPGH · Pilot voice capacity (operators)", description: "Operator-only aggregate voice capacity for the permit practice pilot." },
  "/operator/admin": { title: "OneStopPGH · Admin (access codes and usage)", description: "Administrator-only access codes, AI usage and accounts for the permit practice pilot." },
  ...Object.fromEntries(WORKFLOW_IDS.map(id => [WORKFLOWS[id].path, {
    title: `OneStopPGH ${WORKFLOWS[id].title} · Practice`,
    description: `${WORKFLOWS[id].summary} Practice only; nothing is filed, paid, scheduled or verified.`,
  }])),
};

/** Next.js metadata for one route: title, description and their social-card copies. */
export function routeMetadata(path: string): Metadata {
  const { title, description } = ROUTE_META[path] ?? ROUTE_META["/"];
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}
