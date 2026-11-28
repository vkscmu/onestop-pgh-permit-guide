// Operators are named explicitly by account ID. Unset or empty means no operators.
export function isVoiceOperator(userId: string | undefined, configured = process.env.VOICE_OPERATOR_IDS) {
  if (!userId || !configured) return false;
  return configured.split(",").map(id => id.trim()).filter(Boolean).includes(userId);
}
