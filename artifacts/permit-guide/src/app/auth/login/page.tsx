import { routeMetadata } from "@/lib/route-meta";
import { LoginRoute } from "../../routes";

export const metadata = routeMetadata("/auth/login");
export default function Page() { return <LoginRoute />; }
