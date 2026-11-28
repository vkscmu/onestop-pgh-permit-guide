import { routeMetadata } from "@/lib/route-meta";
import { OperatorVoiceRoute } from "../../routes";

export const metadata = routeMetadata("/operator/voice");
export default function Page() { return <OperatorVoiceRoute />; }
