import { routeMetadata } from "@/lib/route-meta";
import { SignupRoute } from "../../routes";

export const metadata = routeMetadata("/auth/signup");
export default function Page() { return <SignupRoute />; }
