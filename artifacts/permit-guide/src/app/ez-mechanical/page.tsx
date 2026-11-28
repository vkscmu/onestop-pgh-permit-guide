import { routeMetadata } from "@/lib/route-meta";
import { EzMechanicalRoute } from "../routes";

export const metadata = routeMetadata("/ez-mechanical");
export default function Page() { return <EzMechanicalRoute />; }
