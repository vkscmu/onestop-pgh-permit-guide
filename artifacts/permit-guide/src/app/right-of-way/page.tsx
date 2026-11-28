import { routeMetadata } from "@/lib/route-meta";
import { RightOfWayRoute } from "../routes";

export const metadata = routeMetadata("/right-of-way");
export default function Page() { return <RightOfWayRoute />; }
