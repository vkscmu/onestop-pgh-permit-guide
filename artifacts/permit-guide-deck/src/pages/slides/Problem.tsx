export default function Problem() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute left-0 top-0 h-full w-[34vw] bg-text px-[6vw] py-[8vh] flex flex-col justify-between">
        <div className="font-mono text-[1.5vw] tracking-[0.12em] uppercase text-accent">Why it matters</div>
        <h2 className="font-display font-extrabold text-[6vw] leading-[0.95] tracking-tight text-bg">The problem</h2>
      </div>
      <div className="absolute left-[40vw] right-[6vw] top-[8vh] bottom-[8vh] flex flex-col justify-center">
        <div className="border-t-2 border-text py-[4vh] flex gap-[2.4vw] items-baseline"><span className="font-mono text-[1.6vw] text-red">A</span><p className="text-[2.6vw] font-medium leading-snug">Permit forms are long, technical and unfamiliar</p></div>
        <div className="border-t-2 border-text py-[4vh] flex gap-[2.4vw] items-baseline"><span className="font-mono text-[1.6vw] text-red">B</span><p className="text-[2.6vw] font-medium leading-snug">Residents are unsure which permit they even need</p></div>
        <div className="border-t-2 border-b-2 border-text py-[4vh] flex gap-[2.4vw] items-baseline"><span className="font-mono text-[1.6vw] text-red">C</span><p className="text-[2.6vw] font-medium leading-snug">Mistakes surface only after the real application is filed</p></div>
      </div>
    </div>
  );
}
