import { routeMetadata } from "@/lib/route-meta";
import { OperatorAdminRoute } from "../../routes";

export const metadata = routeMetadata("/operator/admin");
export default function Page() { return <OperatorAdminRoute />; }
