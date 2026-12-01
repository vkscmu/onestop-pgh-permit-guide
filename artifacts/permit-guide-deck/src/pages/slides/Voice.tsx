export default function Voice() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-0 top-0 h-full w-[42vw] bg-accent px-[6vw] py-[8vh] flex flex-col justify-end">
        <h2 className="font-display font-extrabold text-[5.6vw] leading-[0.95] tracking-tight">Voice help you can trust</h2>
      </div>
      <div className="absolute left-[48vw] right-[6vw] top-[8vh] bottom-[8vh] flex flex-col justify-center gap-[6vh]">
        <div><p className="font-mono text-[1.5vw] tracking-[0.12em] uppercase text-primary">Read back</p><p className="mt-[1.2vh] text-[2.6vw] leading-snug font-medium">Spoken dates are read back in full and confirmed</p></div>
        <div><p className="font-mono text-[1.5vw] tracking-[0.12em] uppercase text-primary">Approve</p><p className="mt-[1.2vh] text-[2.6vw] leading-snug font-medium">Nothing fills a field until the resident approves</p></div>
        <div><p className="font-mono text-[1.5vw] tracking-[0.12em] uppercase text-red">Access</p><p className="mt-[1.2vh] text-[2.6vw] leading-snug font-medium">Paid voice requires sign-in</p></div>
      </div>
    </div>
  );
}
