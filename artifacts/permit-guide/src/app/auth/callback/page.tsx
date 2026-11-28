import { routeMetadata } from "@/lib/route-meta";
import { CallbackRoute } from "../../routes";

export const metadata = routeMetadata("/auth/callback");
export default function Page() { return <CallbackRoute />; }
