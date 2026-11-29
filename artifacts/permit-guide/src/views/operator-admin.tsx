"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Copy, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { basePath } from "@/lib/config";
import { StaffError, staffApi, type StaffCode, type StaffUser } from "@/lib/staff";
import { cn } from "@/lib/utils";

const TABS = [
  ["codes", "Access codes"],
  ["usage", "AI usage"],
  ["accounts", "Accounts"],
] as const;
type Tab = (typeof TABS)[number][0];

const when = (v: string | null) => (v ? new Date(v).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "Never");
const day = (v: string) => new Date(`${v}T12:00:00`).toLocaleDateString([], { month: "short", day: "numeric" });
const n = (v: number) => v.toLocaleString();
const BUTTON = "rounded-full border border-border px-3 py-1 text-[12px] font-semibold hover:bg-muted disabled:opacity-50";
const INPUT = "mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-[14px]";

function signupLink(code: string) {
  return `${window.location.origin}${basePath()}/auth/signup?code=${encodeURIComponent(code)}`;
}

function CopyButton({ text, label, testId }: { text: () => string; label: string; testId?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={cn(BUTTON, "inline-flex items-center gap-1")} data-testid={testId}
      onClick={async () => { await navigator.clipboard.writeText(text()).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}{done ? "Copied" : label}
    </button>
  );
}

const STATUS_CLASS: Record<StaffCode["status"], string> = {
  active: "bg-emerald-100 text-emerald-900",
  revoked: "bg-red-100 text-red-900",
  expired: "bg-amber-100 text-amber-900",
  "used up": "bg-muted text-muted-foreground",
};

function CodesTab() {
  const client = useQueryClient();
  const codes = useQuery({ queryKey: ["staff", "codes"], queryFn: staffApi.codes });
  const [label, setLabel] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [days, setDays] = useState("30");
  const [count, setCount] = useState("1");
  const [fresh, setFresh] = useState<StaffCode[]>([]);
  const create = useMutation({
    mutationFn: () => staffApi.createCodes({
      label: label.trim(), maxUses: Number(maxUses), count: Number(count), expiresInDays: days.trim() ? Number(days) : null,
    }),
    onSuccess: (r) => { setFresh(r.codes); void client.invalidateQueries({ queryKey: ["staff", "codes"] }); },
  });
  const toggle = useMutation({
    mutationFn: (c: StaffCode) => staffApi.setCodeActive(c.id, !c.isActive),
    onSuccess: () => client.invalidateQueries({ queryKey: ["staff", "codes"] }),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };
  const batch = fresh.map((c) => c.code);

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="rounded-2xl border border-card-border bg-card p-5" data-testid="form-new-codes">
        <h2 className="font-display text-[22px] text-primary">Create codes</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">Each person needs a code to create an account. Share the link or the code itself. A code with unlimited uses is easy to forward, so prefer one code per person or group.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <label className="text-[13px] font-semibold sm:col-span-2">Who it is for
            <input className={INPUT} value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} placeholder="Example: Council office staff" data-testid="input-code-label" />
          </label>
          <label className="text-[13px] font-semibold">Uses each
            <input className={INPUT} type="number" min={0} max={10000} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} data-testid="input-code-uses" />
            <span className="text-[11px] font-normal text-muted-foreground">0 = unlimited</span>
          </label>
          <label className="text-[13px] font-semibold">Expires in (days)
            <input className={INPUT} type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} data-testid="input-code-days" />
            <span className="text-[11px] font-normal text-muted-foreground">Blank = never</span>
          </label>
          <label className="text-[13px] font-semibold">How many codes
            <input className={INPUT} type="number" min={1} max={50} value={count} onChange={(e) => setCount(e.target.value)} data-testid="input-code-count" />
          </label>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button type="submit" disabled={create.isPending} className="rounded-full bg-primary px-5 py-2 text-[14px] font-semibold text-primary-foreground disabled:opacity-60" data-testid="button-create-codes">
            {create.isPending ? "Creating…" : "Create"}
          </button>
          {create.isError && <p role="alert" className="text-[13px] text-destructive">{(create.error as Error).message}</p>}
        </div>
        {fresh.length > 0 && (
          <div className="mt-5 rounded-xl bg-muted/60 p-4" data-testid="new-codes">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-semibold">{fresh.length === 1 ? "New code" : `${fresh.length} new codes`}</p>
              {fresh.length > 1 && <CopyButton label="Copy all links" text={() => fresh.map((c) => signupLink(c.code)).join("\n")} testId="button-copy-all-links" />}
            </div>
            <ul className="mt-2 space-y-2">
              {fresh.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                  <code className="rounded bg-background px-2 py-1 font-mono text-[14px] tracking-wider" data-testid="text-new-code">{c.code}</code>
                  <CopyButton label="Copy code" text={() => c.code} />
                  <CopyButton label="Copy sign-up link" text={() => signupLink(c.code)} testId="button-copy-link" />
                </li>
              ))}
            </ul>
            {batch.length > 0 && <p className="mt-2 text-[11px] text-muted-foreground">The link opens the sign-up page with the code already filled in.</p>}
          </div>
        )}
      </form>

      <section className="rounded-2xl border border-card-border bg-card p-5">
        <h2 className="font-display text-[22px] text-primary">All codes</h2>
        {codes.isPending ? <p className="mt-3 text-muted-foreground">Loading…</p> : codes.isError ? <p className="mt-3 text-destructive">Could not load codes.</p> : codes.data.codes.length === 0 ? (
          <p className="mt-3 text-[14px] text-muted-foreground" data-testid="text-no-codes">No codes yet. Create one above.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]" data-testid="table-codes">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="py-1 font-medium">Code</th><th className="font-medium">For</th><th className="font-medium">Used</th><th className="font-medium">Expires</th><th className="font-medium">Status</th><th />
              </tr></thead>
              <tbody>
                {codes.data.codes.map((c) => (
                  <tr key={c.id} className="border-t border-border/60 align-top" data-testid={`row-code-${c.code}`}>
                    <td className="py-2 pr-2"><code className="font-mono text-[14px]">{c.code}</code></td>
                    <td className="pr-2">{c.label || <span className="text-muted-foreground">—</span>}
                      {c.redemptions.length > 0 && (
                        <details className="mt-1 text-[12px] text-muted-foreground"><summary className="cursor-pointer">Who signed up ({c.redemptions.length})</summary>
                          <ul className="mt-1">{c.redemptions.map((r) => <li key={r.email + r.redeemedAt}>{r.email} · {when(r.redeemedAt)}</li>)}</ul>
                        </details>)}
                    </td>
                    <td className="pr-2 tabular-nums">{c.uses} / {c.maxUses === 0 ? "∞" : c.maxUses}</td>
                    <td className="pr-2">{c.expiresAt ? when(c.expiresAt) : "Never"}</td>
                    <td className="pr-2"><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_CLASS[c.status])}>{c.status}</span></td>
                    <td className="space-x-1 whitespace-nowrap py-2 text-right">
                      <CopyButton label="Link" text={() => signupLink(c.code)} />
                      <button type="button" className={BUTTON} disabled={toggle.isPending} onClick={() => toggle.mutate(c)} data-testid={`button-toggle-${c.code}`}>{c.isActive ? "Revoke" : "Restore"}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl bg-muted/60 p-3">
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-[24px] font-bold leading-none tabular-nums">{value}</p>
      {note && <p className="mt-1 text-[11px] text-muted-foreground">{note}</p>}
    </div>
  );
}

function UsageTab() {
  const [days, setDays] = useState(14);
  const usage = useQuery({ queryKey: ["staff", "usage", days], queryFn: () => staffApi.usage(days), refetchInterval: 60_000 });
  if (usage.isPending) return <p className="text-muted-foreground">Loading…</p>;
  if (usage.isError) return <p className="text-destructive">Could not load usage.</p>;
  const u = usage.data;
  const peak = Math.max(1, ...u.byDay.map((d) => d.calls));
  const tokens = (s: { promptTokens: number; completionTokens: number }) => s.promptTokens + s.completionTokens;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">Counts only. Questions, answers and drafts are never stored here.</p>
        <label className="text-[13px]">Period{" "}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-lg border border-input bg-background px-2 py-1" data-testid="select-usage-days">
            {[7, 14, 30, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="usage-totals">
        <Stat label="AI calls" value={n(u.totals.calls)} />
        <Stat label="Tokens used" value={n(tokens(u.totals))} note={`${n(u.totals.promptTokens)} in · ${n(u.totals.completionTokens)} out`} />
        <Stat label="Failed calls" value={n(u.totals.errors)} note={u.totals.calls ? `${Math.round((u.totals.errors / u.totals.calls) * 100)}% of calls` : undefined} />
        <Stat label="Active accounts" value={n(u.byUser.length)} />
      </div>

      <section className="rounded-2xl border border-card-border bg-card p-5">
        <h2 className="font-display text-[22px] text-primary">By day</h2>
        {u.byDay.length === 0 ? <p className="mt-3 text-[14px] text-muted-foreground">No AI calls in this period.</p> : (
          <ul className="mt-3 space-y-1 text-[13px]" data-testid="usage-by-day">
            {u.byDay.map((d) => (
              <li key={d.date} className="grid grid-cols-[64px_1fr_auto] items-center gap-3">
                <span className="text-muted-foreground">{day(d.date)}</span>
                <span className="h-3 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-primary" style={{ width: `${(d.calls / peak) * 100}%` }} /></span>
                <span className="tabular-nums">{n(d.calls)} calls · {n(tokens(d))} tokens{d.errors ? ` · ${d.errors} failed` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-card-border bg-card p-5">
          <h2 className="font-display text-[22px] text-primary">By account</h2>
          <table className="mt-3 w-full text-[13px]" data-testid="usage-by-user">
            <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th className="font-medium">Account</th><th className="text-right font-medium">Calls</th><th className="text-right font-medium">Tokens</th><th className="text-right font-medium">Last</th></tr></thead>
            <tbody>
              {u.byUser.map((r) => (
                <tr key={r.user_id ?? "guest"} className="border-t border-border/60">
                  <td className="max-w-[200px] truncate py-1 pr-2">{r.email ?? "Signed-out visitor"}</td>
                  <td className="text-right tabular-nums">{n(r.calls)}{r.errors ? <span className="text-destructive"> ({r.errors} failed)</span> : null}</td>
                  <td className="text-right tabular-nums">{n(tokens(r))}</td>
                  <td className="pl-2 text-right text-muted-foreground">{day(r.lastUsed.slice(0, 10))}</td>
                </tr>
              ))}
              {u.byUser.length === 0 && <tr><td colSpan={4} className="py-2 text-muted-foreground">None yet.</td></tr>}
            </tbody>
          </table>
        </section>
        <section className="space-y-6">
          <div className="rounded-2xl border border-card-border bg-card p-5">
            <h2 className="font-display text-[22px] text-primary">By feature</h2>
            <ul className="mt-3 space-y-1 text-[13px]">
              {u.byKind.map((k) => <li key={k.kind} className="flex justify-between"><span>{k.kind}</span><span className="tabular-nums">{n(k.calls)} calls · {n(tokens(k))} tokens</span></li>)}
              {u.byKind.length === 0 && <li className="text-muted-foreground">None yet.</li>}
            </ul>
          </div>
          <div className="rounded-2xl border border-card-border bg-card p-5" data-testid="usage-errors">
            <h2 className="font-display text-[22px] text-primary">Recent failures</h2>
            <ul className="mt-3 space-y-1 text-[13px]">
              {u.recentErrors.map((e) => (
                <li key={e.at + e.kind}><span className="text-muted-foreground">{when(e.at)}</span> · {e.kind}{e.workflow ? ` (${e.workflow})` : ""} · <code>{e.errorType || "error"}</code>{e.email ? ` · ${e.email}` : ""}</li>
              ))}
              {u.recentErrors.length === 0 && <li className="text-muted-foreground">No failed calls in this period.</li>}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}

function AccountsTab({ selfId }: { selfId?: string }) {
  const client = useQueryClient();
  const users = useQuery({ queryKey: ["staff", "users"], queryFn: staffApi.users });
  const setActive = useMutation({
    mutationFn: ({ u, active }: { u: StaffUser; active: boolean }) => staffApi.setUserActive(u.id, active),
    onSuccess: () => client.invalidateQueries({ queryKey: ["staff", "users"] }),
  });
  if (users.isPending) return <p className="text-muted-foreground">Loading…</p>;
  if (users.isError) return <p className="text-destructive">Could not load accounts.</p>;
  return (
    <section className="rounded-2xl border border-card-border bg-card p-5">
      <h2 className="font-display text-[22px] text-primary">Accounts</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">Pausing an account signs it out everywhere and blocks sign-in until you restore it. Its saved drafts are kept.</p>
      {setActive.isError && <p role="alert" className="mt-2 text-[13px] text-destructive">{(setActive.error as Error).message}</p>}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[600px] text-[13px]" data-testid="table-accounts">
          <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th className="py-1 font-medium">Email</th><th className="font-medium">Joined</th><th className="font-medium">Last sign-in</th><th className="text-right font-medium">AI calls (7 days)</th><th /></tr></thead>
          <tbody>
            {users.data.users.map((u) => (
              <tr key={u.id} className="border-t border-border/60" data-testid={`row-account-${u.email}`}>
                <td className="py-2 pr-2">{u.email}{u.isStaff && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px]">admin</span>}{!u.isActive && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[11px] text-red-900">paused</span>}</td>
                <td className="pr-2">{when(u.joinedAt)}</td>
                <td className="pr-2">{when(u.lastLogin)}</td>
                <td className="pr-2 text-right tabular-nums">{n(u.callsLast7Days)}</td>
                <td className="text-right">
                  {!u.isStaff && u.id !== selfId && (
                    <button type="button" className={BUTTON} disabled={setActive.isPending} onClick={() => setActive.mutate({ u, active: !u.isActive })} data-testid={`button-pause-${u.email}`}>{u.isActive ? "Pause" : "Restore"}</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function OperatorAdminPage() {
  const auth = useAuth();
  const [tab, setTab] = useState<Tab>("codes");
  const gate = useQuery({
    queryKey: ["staff", "gate"], queryFn: staffApi.codes, enabled: auth.isAuthenticated, retry: false, staleTime: 30_000,
  });
  const denied = gate.error instanceof StaffError ? gate.error : null;
  const client = useQueryClient();

  let body;
  if (auth.isLoading) body = <p className="text-muted-foreground">Checking your login…</p>;
  else if (!auth.isAuthenticated) body = (
    <div className="rounded-2xl border border-card-border bg-card p-6">
      <p>Log in with an administrator account.</p>
      <button type="button" onClick={auth.login} className="mt-3 rounded-full bg-primary px-4 py-2 text-[14px] font-semibold text-primary-foreground" data-testid="button-admin-login">Log in</button>
    </div>
  );
  else if (denied?.status === 403) body = (
    <div className="rounded-2xl border border-card-border bg-card p-6" data-testid="text-admin-denied">
      <p className="font-semibold">This account is not an administrator.</p>
      <p className="mt-2 text-[14px] text-muted-foreground">To grant access, add this account ID to the <code>STAFF_USER_IDS</code> setting (comma-separated), or mark the account as staff in the Django admin:</p>
      <code className="mt-2 inline-block rounded bg-muted px-2 py-1 text-[13px]" data-testid="text-account-id">{denied.accountId ?? auth.user?.id}</code>
    </div>
  );
  else if (gate.isError) body = <p className="text-destructive">The admin page is unavailable. Try again shortly.</p>;
  else if (gate.isPending) body = <p className="text-muted-foreground">Loading…</p>;
  else body = (
    <>
      <div role="tablist" aria-label="Admin sections" className="mb-5 flex gap-1 border-b border-border">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)} data-testid={`tab-${id}`}
            className={cn("-mb-px border-b-2 px-4 py-2 text-[14px] font-semibold", tab === id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</button>
        ))}
        <button type="button" className={cn(BUTTON, "ml-auto mb-1 inline-flex items-center gap-1")} onClick={() => client.invalidateQueries({ queryKey: ["staff"] })}><RefreshCw className="h-3 w-3" />Refresh</button>
      </div>
      {tab === "codes" && <CodesTab />}
      {tab === "usage" && <UsageTab />}
      {tab === "accounts" && <AccountsTab selfId={auth.user?.id} />}
    </>
  );

  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="bg-sidebar text-sidebar-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-sidebar-foreground/60">Administrators only</p>
            <h1 className="font-display text-[30px] leading-tight">Pilot admin</h1>
          </div>
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] hover:underline"><ArrowLeft className="h-3.5 w-3.5" />Permit guide</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{body}</main>
    </div>
  );
}
