import { routeMetadata } from "@/lib/route-meta";
import { EzElectricalRoute } from "../routes";

export const metadata = routeMetadata("/ez-electrical");
export default function Page() { return <EzElectricalRoute />; }
