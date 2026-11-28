import { routeMetadata } from "@/lib/route-meta";
import { EzBuildingRoute } from "../routes";

// Old bookmarks: same page and the same draft/file identifiers as /ez-building.
export const metadata = routeMetadata("/fence");
export default function Page() { return <EzBuildingRoute />; }
