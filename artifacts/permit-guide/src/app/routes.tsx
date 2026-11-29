"use client";

/**
 * Every page, loaded only when its route is opened. Pages read localStorage and
 * sessionStorage (guest drafts, chat logs) while rendering, so they render in
 * the browser only (ssr: false), as they did in the single-page app.
 */
import dynamic from "next/dynamic";
import type { WorkflowId } from "@workspace/permit-workflows";

function Loading() {
  return <div className="min-h-[100dvh]"><p role="status" className="sr-only">Loading…</p></div>;
}
// next/dynamic needs the options written inline as an object literal.
export const LandingRoute = dynamic(() => import("@/views/landing"), { ssr: false, loading: Loading });
export const RightOfWayRoute = dynamic(() => import("@/views/home"), { ssr: false, loading: Loading });
export const EzBuildingRoute = dynamic(() => import("@/views/fence"), { ssr: false, loading: Loading });
export const PermitNeedRoute = dynamic(() => import("@/views/permit-need"), { ssr: false, loading: Loading });
export const OperatorVoiceRoute = dynamic(() => import("@/views/operator-voice"), { ssr: false, loading: Loading });
export const OperatorAdminRoute = dynamic(() => import("@/views/operator-admin"), { ssr: false, loading: Loading });
export const LoginRoute = dynamic(() => import("@/views/auth/login"), { ssr: false, loading: Loading });
export const SignupRoute = dynamic(() => import("@/views/auth/signup"), { ssr: false, loading: Loading });
export const CallbackRoute = dynamic(() => import("@/views/auth/callback"), { ssr: false, loading: Loading });

const Ez = dynamic(() => import("@/views/ez"), { ssr: false, loading: Loading });
export const EzMechanicalRoute = () => <Ez trade="mechanical" />;
export const EzElectricalRoute = () => <Ez trade="electrical" />;

const Workflow = dynamic(() => import("@/views/workflow"), { ssr: false, loading: Loading });
export const WorkflowRoute = ({ id }: { id: WorkflowId }) => <Workflow key={id} id={id} />;
