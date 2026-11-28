import { routeMetadata } from "@/lib/route-meta";
import { EzBuildingRoute } from "../routes";

export const metadata = routeMetadata("/ez-building");
export default function Page() { return <EzBuildingRoute />; }
