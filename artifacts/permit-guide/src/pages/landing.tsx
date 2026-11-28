import { Link } from "wouter";
import { ArrowRight, ExternalLink, FileText, Building2, Cog, Route as RouteIcon, ShieldCheck, Zap } from "lucide-react";
import { PORTAL_URL } from "@/lib/intake";
import { WORKFLOWS } from "@workspace/permit-workflows";
import { WORKFLOW_META } from "@/lib/workflow";
import { Hammer, Home, CalendarClock, PlugZap, DoorOpen } from "lucide-react";

const CHOICES: { id: string; href: string; icon: typeof Zap; kicker: string; title: string; body: string; when: string; steps: string }[] = [
  { id: "fence", href: "/ez-building", icon: Building2, kicker: "EZ Permit · Building & Development", title: "EZ Building",
    body: "Prepare a building project, from structure and work type through project details, location, documents and review.",
    when: "Choose the work that applies to your project. A fence is one example, not the only purpose of this form.", steps: "6 steps" },
  { id: "row", href: "/right-of-way", icon: RouteIcon, kicker: "DOMI · Right-of-way", title: "Right-of-way request",
    body: "Draft a street or sidewalk occupancy request with a helper that reads each answer and a county location lookup.",
    when: "Opening, Barricade or Pole requests. Sidewalk repairs may use a different permit.", steps: "5 steps" },
  { id: "mechanical", href: "/ez-mechanical", icon: Cog, kicker: "EZ Permit", title: "EZ Mechanical",
    body: "Preview eligibility, work scope and license selection questions for small HVAC and mechanical jobs.",
    when: "Heating/ventilation systems or exterior mechanical equipment.", steps: "Ends at License Selection" },
  { id: "electrical", href: "/ez-electrical", icon: Zap, kicker: "EZ Permit", title: "EZ Electrical",
    body: "Preview the captured EZ Electrical questions, including SPID and whether you are doing the work yourself.",
    when: "Device/fixture replacement, power and lighting, roof-mounted solar or in-kind service reconnects.", steps: "Ends at License Selection" },
  ...([
    ["occupancy-only", DoorOpen, "Changing how a building or unit is used, without assuming construction."],
    ["pre-application", CalendarClock, "You want to organize questions for City staff before applying. No meeting is booked here."],
    ["demolition-entire", Hammer, "Removing an entire structure. Separate from interior demolition."],
    ["demolition-interior", Home, "Removing or installing a non-bearing interior wall. Ends at License Selection."],
    ["standard-electrical", PlugZap, "Electrical work beyond the EZ options, such as generators, pools or larger services."],
    ["standard-mechanical", Cog, "Mechanical work beyond EZ, such as exhaust, fuel gas, hydronic or refrigeration systems."],
  ] as const).map(([id, icon, when]) => ({ id, href: WORKFLOWS[id].path, icon, kicker: WORKFLOW_META[id].kicker, title: WORKFLOWS[id].title, body: WORKFLOWS[id].summary, when, steps: WORKFLOW_META[id].steps })),
];

export default function Landing() {
  return (
    <div className="paper-grain relative min-h-[100dvh]">
      <header className="relative z-10 bg-sidebar text-sidebar-foreground">
        <div className="bg-sidebar-primary text-sidebar-primary-foreground">
          <p className="mx-auto max-w-6xl px-5 py-1.5 text-center text-[12px] font-semibold tracking-wide" data-testid="text-landing-banner">
            Practice space · Not affiliated with or approved by the City of Pittsburgh · Nothing here is filed, paid or verified
          </p>
        </div>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <div>
            <p className="text-[26px] font-bold leading-none tracking-tight">OneStop<span className="text-sidebar-primary">PGH</span></p>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-sidebar-foreground/60">Permit practice space</p>
          </div>
          <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border px-3 py-1.5 text-[13px] hover:border-sidebar-primary" data-testid="link-landing-portal">Official City portal<ExternalLink className="h-3 w-3" /></a>
        </div>
        <div className="mx-auto max-w-6xl px-5 pb-14 pt-6 md:pb-20 md:pt-10">
          <div className="amber-rule mb-5" />
          <h1 className="font-display max-w-3xl text-[38px] leading-[1.05] md:text-[60px]">Rehearse your Pittsburgh permit before the real one.</h1>
          <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-sidebar-foreground/75">
            Pick the application closest to your project. Each simulator mirrors questions observed in the OneStopPGH portal so you can prepare your own answers, then copy them into the official portal yourself.
          </p>
        </div>
      </header>

      <main className="relative z-10 mx-auto -mt-8 max-w-6xl px-5 pb-20">
        <Link href="/do-i-need-a-permit" data-testid="link-landing-permit-need"
          className="group mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent px-6 py-5 text-accent-foreground transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:px-7">
          <span>
            <span className="block font-mono text-[11px] uppercase tracking-[0.18em] opacity-70">Not sure where to start?</span>
            <span className="font-display block text-[26px] leading-tight">Do I need a permit?</span>
            <span className="block text-[14px] opacity-80">Describe your project, typed or out loud, and get pointed to the right practice form. Not a City decision.</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold">Ask the guide<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
        </Link>
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="list-simulators">
          {CHOICES.map(({ id, href, icon: Icon, kicker, title, body, when, steps }, i) => (
            <li key={id} className="animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500" style={{ animationDelay: `${i * 70}ms` }}>
              <Link href={href} data-testid={`link-landing-${id}`}
                className="group flex h-full flex-col rounded-2xl border border-card-border bg-card p-6 shadow-[0_1px_0_hsl(36_20%_84%),0_20px_40px_-30px_hsl(218_52%_16%/.35)] transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:p-7">
                <div className="flex items-start justify-between gap-4">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground transition-colors group-hover:bg-accent group-hover:text-accent-foreground"><Icon className="h-5 w-5" /></span>
                  <span className="rounded-full bg-muted px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">{steps}</span>
                </div>
                <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{kicker}</p>
                <h2 className="font-display mt-1 text-[26px] leading-tight text-primary">{title}</h2>
                <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">{body}</p>
                <p className="mt-4 border-l-2 border-accent pl-3 text-[13px] text-foreground/80">{when}</p>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-6 text-[14px] font-semibold text-primary">
                  Start practicing<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <section className="mt-14 grid gap-6 md:grid-cols-[1.2fr_1fr]" aria-label="How this works">
          <div className="rounded-2xl border border-border bg-card p-6 md:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">How it works</p>
            <ol className="mt-4 space-y-4 text-[14px] leading-relaxed">
              {[
                ["Start with your answers.", "New drafts start empty, and existing saved answers are kept. Captured examples never prefill a new draft."],
                ["Answer at your pace.", "Each simulator explains where its draft is saved. Typed guides explain fields; they never decide for you."],
                ["Take your answers with you.", "At the end, download a PDF reference with field labels and your answers, plus an optional JSON copy for your records."],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-4"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-[12px] text-primary-foreground">{i + 1}</span><span><strong className="text-primary">{t}</strong> <span className="text-muted-foreground">{d}</span></span></li>
              ))}
            </ol>
          </div>
          <div className="rounded-2xl border-2 border-dashed border-accent bg-secondary/50 p-6 text-secondary-foreground md:p-8" data-testid="text-landing-boundaries">
            <p className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" />What this is not</p>
            <ul className="mt-3 space-y-2 text-[13.5px] leading-relaxed">
              <li>Not an official City application, and not reviewed or approved by the City.</li>
              <li>No permit is submitted, no payment is taken, no license or record is verified.</li>
              <li>Downloads are references for you. Upload them only if the portal accepts those file types; no City JSON import format has been confirmed.</li>
            </ul>
            <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-1.5 text-[13.5px] font-semibold underline underline-offset-4" data-testid="link-landing-portal-apply"><FileText className="h-4 w-4" />Apply for real on OneStopPGH</a>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border">
        <div className="mx-auto max-w-6xl px-5 py-6 text-[12px] leading-relaxed text-muted-foreground">
          Simulators are based on dated captures of the OneStopPGH portal and published City guidance. The portal may change. Use fictional personal details while practicing.
        </div>
      </footer>
    </div>
  );
}
