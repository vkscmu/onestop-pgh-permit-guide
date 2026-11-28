import { routeMetadata } from "@/lib/route-meta";
import { PermitNeedRoute } from "../routes";

export const metadata = routeMetadata("/do-i-need-a-permit");
export default function Page() { return <PermitNeedRoute />; }
