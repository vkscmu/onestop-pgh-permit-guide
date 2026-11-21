// Normalize typography only, not meaning. Never strip negations or attack markers.
export function normalizeAnswer(answer: string) {
  return answer.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}
