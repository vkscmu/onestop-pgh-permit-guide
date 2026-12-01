export default function Guardrails() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-text text-bg font-body">
      <div className="absolute left-[6vw] top-[8vh] font-mono text-[1.5vw] tracking-[0.12em] uppercase text-accent">Boundaries</div>
      <h2 className="absolute left-[6vw] top-[14vh] font-display font-extrabold text-[5vw] leading-none tracking-tight">Guardrails</h2>
      <div className="absolute left-[6vw] right-[6vw] top-[36vh] grid grid-cols-2 gap-x-[6.4vw] gap-y-[6vh]">
        <p className="text-[2.4vw] leading-snug border-t border-bg/40 pt-[2vh]">AI guidance is not official City verification</p>
        <p className="text-[2.4vw] leading-snug border-t border-bg/40 pt-[2vh]">Guests can browse; typed AI help needs sign-in</p>
        <p className="text-[2.4vw] leading-snug border-t border-bg/40 pt-[2vh]">Signup needs an access code</p>
        <p className="text-[2.4vw] leading-snug border-t border-bg/40 pt-[2vh]">Usage logs keep counts only, never resident text</p>
      </div>
    </div>
  );
}
