/** Probe the same browser capability the live SDK needs before opening a paid call. */
export async function checkVoiceAudioSupport() {
  const context = new AudioContext();
  const source = URL.createObjectURL(new Blob([
    "class PermitAudioProbe extends AudioWorkletProcessor { process() { return true; } } registerProcessor('permit-audio-probe', PermitAudioProbe);",
  ], { type: "text/javascript" }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!context.audioWorklet) throw new Error("Live audio is not supported in this browser.");
    await Promise.race([
      Promise.all([context.resume(), context.audioWorklet.addModule(source)]),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Live audio setup timed out. Please try a current Chrome, Edge, Firefox, or Safari browser.")), 8000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    URL.revokeObjectURL(source);
    await context.close().catch(() => {});
  }
}
