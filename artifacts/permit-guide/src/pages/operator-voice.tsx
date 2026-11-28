import { Link } from "wouter";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useAuth } from "@workspace/replit-auth-web";
import { getGetVoiceCapacityQueryKey, useGetVoiceCapacity, type VoiceOperationCapacity } from "@workspace/api-client-react";

const LABEL: Record<string, string> = { session: "Voice connections", extract: "Answer reviews" };
const STATUS: Record<string, { text: string; className: string }> = {
  available: { text: "Available", className: "bg-emerald-100 text-emerald-900" },
  busy: { text: "All concurrent slots in use", className: "bg-amber-100 text-amber-900" },
  low: { text: "Running low", className: "bg-amber-200 text-amber-950" },
  exhausted: { text: "Pilot total used up", className: "bg-red-100 text-red-900" },
};
const LOCAL: Record<string, string> = {
  pilot_daily: "Pilot 24-hour total reached",
  pilot_concurrent: "All concurrent slots busy",
  resident_daily: "A resident's 24-hour allowance reached",
  resident_active: "A resident already had a call reserved",
};
const PROVIDER: Record<string, string> = {
  provider_rate_limited: "Provider refused: rate or capacity limit",
  provider_error: "Provider error or bad response",
  provider_timeout: "Provider timed out",
};

function when(value: string | null) {
  if (!value) return "—";
  const ms = Date.parse(value) - Date.now();
  const time = new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (ms <= 0) return `${time}`;
  const mins = Math.ceil(ms / 60000);
  return `${time} (in ${mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`})`;
}
const ago = (value: string | null) => (value ? new Date(value).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "None in 24 h");
const sum = (o: object) => (Object.values(o) as number[]).reduce((a, b) => a + b, 0);

function CountTable({ title, labels, last24h, lastHour, lastAt, testId }: {
  title: string; labels: Record<string, string>; last24h: object; lastHour: object; lastAt: string | null; testId: string;
}) {
  const day = last24h as Record<string, number>, hour = lastHour as Record<string, number>;
  return (
    <div data-testid={testId}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        <span className="text-[11px] text-muted-foreground">Last: {ago(lastAt)}</span>
      </div>
      <table className="mt-2 w-full text-[13px]">
        <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th className="font-medium">Reason</th><th className="w-14 text-right font-medium">1 h</th><th className="w-14 text-right font-medium">24 h</th></tr></thead>
        <tbody>
          {Object.entries(labels).map(([key, label]) => (
            <tr key={key} className="border-t border-border/60">
              <td className="py-1 pr-2">{label}</td>
              <td className={`py-1 text-right tabular-nums ${hour[key] ? "font-semibold" : "text-muted-foreground"}`}>{hour[key] ?? 0}</td>
              <td className="py-1 text-right tabular-nums">{day[key] ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OperationCard({ op }: { op: VoiceOperationCapacity }) {
  const status = STATUS[op.status] ?? STATUS.available;
  const usedShare = Math.min(100, (op.usedLast24h / op.limits.pilotDaily) * 100);
  const peak = Math.max(1, ...op.hourly.map(h => h.used + h.localLimits + h.providerFailures));
  const providerHour = sum(op.providerFailures.lastHour);
  const localHour = sum(op.localLimits.lastHour);
  return (
    <section className="rounded-2xl border border-card-border bg-card p-6" data-testid={`card-capacity-${op.kind}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[24px] leading-tight text-primary">{LABEL[op.kind] ?? op.kind}</h2>
          <p className="text-[12px] text-muted-foreground">
            Pilot {op.limits.pilotDaily} per rolling 24 h · {op.limits.residentDaily} per resident · {op.limits.concurrent} at once · {Math.round(op.limits.reservationSeconds / 60)} min reservation
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-[12px] font-semibold ${status.className}`} data-testid={`status-capacity-${op.kind}`}>{status.text}</span>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between">
          <p className="text-[32px] font-bold leading-none tabular-nums" data-testid={`text-available-${op.kind}`}>{op.availableLast24h}<span className="ml-1 text-[14px] font-normal text-muted-foreground">of {op.limits.pilotDaily} left</span></p>
          <p className="text-[13px] tabular-nums text-muted-foreground">{op.usedLast24h} used in last 24 h</p>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={op.usedLast24h} aria-valuemax={op.limits.pilotDaily}>
          <div className={`h-full ${op.status === "exhausted" ? "bg-red-600" : op.status === "low" ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${usedShare}%` }} />
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-2">
        <div className="rounded-xl bg-muted/60 p-3">
          <dt className="text-muted-foreground">Next 24-hour slot returns</dt>
          <dd className="mt-0.5 font-semibold" data-testid={`text-daily-recovery-${op.kind}`}>{when(op.nextDailyRecoveryAt)}</dd>
        </div>
        <div className="rounded-xl bg-muted/60 p-3">
          <dt className="text-muted-foreground">Concurrent slots: {op.concurrentAvailable} free, {op.activeReservations} reserved</dt>
          <dd className="mt-0.5 font-semibold" data-testid={`text-concurrent-recovery-${op.kind}`}>{op.activeReservations ? `Next frees ${when(op.nextConcurrentRecoveryAt)}` : "None reserved"}</dd>
        </div>
      </dl>

      {(providerHour > 0 || localHour > 0) && (
        <p className="mt-4 rounded-xl border-l-4 border-accent bg-accent/10 px-3 py-2 text-[13px]" data-testid={`text-diagnosis-${op.kind}`}>
          {providerHour > 0
            ? `${providerHour} provider failure(s) in the last hour after our limits allowed the request. This points to the provider, not the pilot quota.`
            : `${localHour} request(s) turned away by pilot limits in the last hour. The provider was not called for these.`}
        </p>
      )}

      <div className="mt-5">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Last 24 hours, by hour</p>
        <div className="mt-2 flex h-16 items-end gap-[3px]" aria-label="Hourly admitted, limited and failed requests">
          {op.hourly.map(h => (
            <div key={h.hourStart} className="flex flex-1 flex-col-reverse" title={`${new Date(h.hourStart).toLocaleTimeString([], { hour: "numeric" })}: ${h.used} admitted, ${h.localLimits} limited, ${h.providerFailures} provider failures`}>
              <div className="bg-primary/70" style={{ height: `${(h.used / peak) * 64}px` }} />
              <div className="bg-amber-500" style={{ height: `${(h.localLimits / peak) * 64}px` }} />
              <div className="bg-red-600" style={{ height: `${(h.providerFailures / peak) * 64}px` }} />
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1"><i className="h-2 w-2 bg-primary/70" />Admitted</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 bg-amber-500" />Turned away by pilot limits</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 bg-red-600" />Provider failures</span>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
        <CountTable title="Turned away by pilot limits" labels={LOCAL} testId={`table-local-${op.kind}`} {...op.localLimits} />
        <CountTable title="Provider failures" labels={PROVIDER} testId={`table-provider-${op.kind}`} {...op.providerFailures} />
      </div>
    </section>
  );
}

export default function OperatorVoicePage() {
  const auth = useAuth();
  const query = useGetVoiceCapacity({ query: { queryKey: getGetVoiceCapacityQueryKey(), enabled: auth.isAuthenticated, refetchInterval: 30_000, retry: false } });
  const error = query.error as { status?: number; data?: { accountId?: string; error?: string } } | null;

  let body;
  if (auth.isLoading) body = <p className="text-muted-foreground">Checking your login…</p>;
  else if (!auth.isAuthenticated) body = (
    <div className="rounded-2xl border border-card-border bg-card p-6">
      <p>Log in with an operator account to see pilot voice capacity.</p>
      <button type="button" onClick={() => { window.location.href = `/api/login?returnTo=${encodeURIComponent(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/operator/voice`)}`; }} className="mt-3 rounded-full bg-primary px-4 py-2 text-[14px] font-semibold text-primary-foreground" data-testid="button-operator-login">Log in</button>
    </div>
  );
  else if (error?.status === 403) body = (
    <div className="rounded-2xl border border-card-border bg-card p-6" data-testid="text-operator-denied">
      <p className="font-semibold">This account is not a pilot operator.</p>
      <p className="mt-2 text-[14px] text-muted-foreground">To grant access, an administrator adds this account ID to the <code>VOICE_OPERATOR_IDS</code> setting:</p>
      <code className="mt-2 inline-block rounded bg-muted px-2 py-1 text-[13px]" data-testid="text-account-id">{error.data?.accountId ?? auth.user?.id}</code>
    </div>
  );
  else if (query.isError) body = <p className="text-destructive">{error?.data?.error ?? "Capacity data is unavailable. Try again shortly."}</p>;
  else if (!query.data) body = <p className="text-muted-foreground">Loading capacity…</p>;
  else body = (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
        <span>Updated {new Date(query.data.generatedAt).toLocaleTimeString()} · refreshes every 30 seconds · "Running low" means {Math.round(query.data.lowCapacityShare * 100)}% or less of the pilot total remains</span>
        <button type="button" onClick={() => query.refetch()} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 hover:bg-muted" data-testid="button-refresh-capacity">
          <RefreshCw className={`h-3 w-3 ${query.isFetching ? "animate-spin" : ""}`} />Refresh
        </button>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {query.data.operations.map(op => <OperationCard key={op.kind} op={op} />)}
      </div>
      <p className="mt-6 max-w-3xl text-[12px] text-muted-foreground">
        Counts are aggregate only. Resident accounts, transcripts and connection links are never shown here. Limits count attempts, including failed provider calls, so a provider outage also uses pilot capacity.
      </p>
    </>
  );

  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="bg-sidebar text-sidebar-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-sidebar-foreground/60">Operators only</p>
            <h1 className="font-display text-[30px] leading-tight">Pilot voice capacity</h1>
          </div>
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] hover:underline"><ArrowLeft className="h-3.5 w-3.5" />Permit guide</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{body}</main>
    </div>
  );
}
