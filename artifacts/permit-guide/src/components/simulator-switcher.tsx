import { Link } from "wouter";
import { HelpCircle, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";

export const SIMULATORS = [
  { id: "fence", href: "/ez-building", label: "EZ Building" },
  { id: "row", href: "/right-of-way", label: "Right-of-way" },
  { id: "mechanical", href: "/ez-mechanical", label: "EZ Mechanical" },
  { id: "electrical", href: "/ez-electrical", label: "EZ Electrical" },
] as const;
export type SimulatorId = (typeof SIMULATORS)[number]["id"];

/** Compact switcher between all four practice simulators plus home. Sits on the dark header. */
export function SimulatorSwitcher({ current }: { current: SimulatorId }) {
  return (
    <nav aria-label="Practice simulators" className="no-print max-w-full" data-testid="nav-simulators">
      <ul className="flex w-fit max-w-full flex-wrap items-center gap-0.5 rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-0.5 text-[12.5px]">
        <li>
          <Link href="/" data-testid="link-sim-home" aria-label="All simulators"
            className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground">
            <LayoutGrid className="h-3.5 w-3.5" />All simulators
          </Link>
        </li>
        {SIMULATORS.map(s => (
          <li key={s.id}>
            <Link href={s.href} aria-current={s.id === current ? "page" : undefined} data-testid={`link-sim-${s.id}`}
              className={cn("block whitespace-nowrap rounded-full px-3 py-1.5 font-medium transition-colors",
                s.id === current ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground")}>
              {s.label}
            </Link>
          </li>
        ))}
        <li>
          <Link href="/do-i-need-a-permit" data-testid="link-sim-permit-need"
            className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 font-medium text-sidebar-primary transition-colors hover:bg-sidebar-accent">
            <HelpCircle className="h-3.5 w-3.5" />Do I need a permit?
          </Link>
        </li>
      </ul>
    </nav>
  );
}
