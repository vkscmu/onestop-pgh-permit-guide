import { routeMetadata } from "@/lib/route-meta";
import { LandingRoute } from "./routes";

export const metadata = routeMetadata("/");
export default function Page() { return <LandingRoute />; }
