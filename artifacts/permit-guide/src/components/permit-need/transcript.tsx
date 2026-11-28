import { useEffect, useRef } from "react";
import { Mic, Keyboard } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NeedTurn } from "@/lib/permit-need";

const STARTERS = [
  "Replacing my back deck stairs with the same size",
  "Putting a 4-foot fence along the side yard",
  "Swapping an old furnace for a new one",
  "A dumpster on the street for two days",
];

export function Transcript({ turns, busy, onStarter }: { turns: NeedTurn[]; busy: boolean; onStarter: (s: string) => void }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [turns.length, busy]);

  if (!turns.length) return (
    <div className="px-1 py-6" data-testid="state-empty">
      <p className="font-display text-[26px] leading-tight text-primary md:text-[30px]">What are you planning to do?</p>
      <p className="mt-2 max-w-prose text-[14.5px] leading-relaxed text-muted-foreground">
        Describe the work in your own words: what, where on the property, and roughly how big. No names, phone numbers or addresses needed.
      </p>
      <p className="mt-6 font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted-foreground">Or start from one of these</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {STARTERS.map((s, i) => <li key={s}>
          <button type="button" onClick={() => onStarter(s)} data-testid={`button-starter-${i}`}
            className="rounded-full border border-border bg-card px-3.5 py-2 text-left text-[13px] transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {s}
          </button>
        </li>)}
      </ul>
    </div>
  );

  return (
    <ol className="space-y-4" aria-label="Conversation" data-testid="list-turns">
      {turns.map((t, i) => {
        const you = t.role === "user";
        const Icon = t.source === "voice" ? Mic : Keyboard;
        return <li key={t.id} className={cn("flex animate-in fade-in slide-in-from-bottom-1 duration-300", you ? "justify-end" : "justify-start")} data-testid={`turn-${i}`}>
          <div className={cn("max-w-[88%] rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed",
            you ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-card-border bg-card")}>
            <p className={cn("mb-1 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em]", you ? "text-primary-foreground/60" : "text-muted-foreground")}>
              <Icon className="h-3 w-3" aria-hidden />{you ? "You" : "Guide"}<span className="sr-only">{t.source === "voice" ? " (spoken)" : " (typed)"}</span>
            </p>
            <p className="whitespace-pre-wrap break-words">{t.content}</p>
          </div>
        </li>;
      })}
      {busy && <li className="flex justify-start" data-testid="state-busy">
        <div className="w-[70%] max-w-sm space-y-2 rounded-2xl rounded-bl-md border border-card-border bg-card px-4 py-3" aria-hidden>
          <div className="h-2.5 w-1/3 animate-pulse rounded bg-muted" />
          <div className="h-2.5 w-full animate-pulse rounded bg-muted [animation-delay:120ms]" />
          <div className="h-2.5 w-4/5 animate-pulse rounded bg-muted [animation-delay:240ms]" />
        </div>
      </li>}
      <div ref={end} />
    </ol>
  );
}
