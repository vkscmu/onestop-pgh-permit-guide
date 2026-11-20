type Turn = { role: "user" | "assistant"; content: string };
type Change = { field: string; value: string };
export function validCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasConfirmation(value: string, evidence: unknown, turns: Turn[]) {
  if (!record(evidence) || evidence.value !== value || !Array.isArray(evidence.sourceTurnIndices) || !evidence.sourceTurnIndices.length) return false;
  const readback = evidence.readbackTurnIndex;
  const confirmation = evidence.confirmationTurnIndex;
  if (typeof readback !== "number" || !Number.isInteger(readback) || turns[readback]?.role !== "assistant" ||
      typeof confirmation !== "number" || !Number.isInteger(confirmation) || confirmation <= readback || turns[confirmation]?.role !== "user") return false;
  return evidence.sourceTurnIndices.every(i =>
    typeof i === "number" && Number.isInteger(i) && i >= 0 && i < readback &&
    turns[i]?.role === "user" && !!turns[i].content.trim());
}
/** The model interprets spoken language; code checks calendar/range correctness
 * and that confirmation evidence references real turns in the proper order. */
export function filterDateChanges<T extends Change>(changes: T[], evidence: unknown, turns: Turn[], context: Record<string, string>) {
  const notes: string[] = [];
  let safe = changes.filter(change => {
    if (change.field !== "startDate" && change.field !== "endDate") return true;
    if (!validCalendarDate(change.value) || !record(evidence) || !hasConfirmation(change.value, evidence[change.field], turns)) {
      notes.push(`${change.field === "startDate" ? "Start" : "End"} date was left out. Please give and confirm the full month, day, and four-digit year.`);
      return false;
    }
    return true;
  });
  const start = safe.find(c => c.field === "startDate")?.value ?? context.startDate ?? "";
  const end = safe.find(c => c.field === "endDate")?.value ?? context.endDate ?? "";
  if (validCalendarDate(start) && validCalendarDate(end) && end < start && safe.some(c => c.field === "startDate" || c.field === "endDate")) {
    safe = safe.filter(c => c.field !== "startDate" && c.field !== "endDate");
    notes.push("Date suggestions were left out because the end date is before the start date. Please confirm which complete date needs correcting.");
  }
  return { changes: safe, notes };
}
