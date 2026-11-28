import { notFound } from "next/navigation";
import { WORKFLOWS, WORKFLOW_IDS, type WorkflowId } from "@workspace/permit-workflows";
import { routeMetadata } from "@/lib/route-meta";
import { WorkflowRoute } from "../routes";

type Props = { params: Promise<{ workflow: string }> };

// The six newer simulators, each at its own top-level path. Anything else is a 404.
export const dynamicParams = false;
export function generateStaticParams() {
  return WORKFLOW_IDS.map(id => ({ workflow: WORKFLOWS[id].path.slice(1) }));
}

function workflowAt(segment: string): WorkflowId | undefined {
  return WORKFLOW_IDS.find(id => WORKFLOWS[id].path === `/${segment}`);
}

export async function generateMetadata({ params }: Props) {
  return routeMetadata(`/${(await params).workflow}`);
}

export default async function Page({ params }: Props) {
  const id = workflowAt((await params).workflow);
  if (!id) notFound();
  return <WorkflowRoute id={id} />;
}
