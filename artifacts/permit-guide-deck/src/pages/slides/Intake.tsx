export default function Intake() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <h2 className="absolute left-[6vw] top-[8vh] font-display font-extrabold text-[5vw] leading-none tracking-tight">Guided intake</h2>
      <div className="absolute left-[6vw] right-[6vw] top-[34vh] grid grid-cols-3 gap-[4vw]">
        <div><p className="font-display font-extrabold text-[9vw] leading-none text-accent">1</p><div className="h-[0.4vh] bg-text my-[3vh]" /><p className="text-[2.4vw] leading-snug font-medium">Contact details first, then short steps</p></div>
        <div><p className="font-display font-extrabold text-[9vw] leading-none text-primary">2</p><div className="h-[0.4vh] bg-text my-[3vh]" /><p className="text-[2.4vw] leading-snug font-medium">Examples and help on every field</p></div>
        <div><p className="font-display font-extrabold text-[9vw] leading-none text-red">3</p><div className="h-[0.4vh] bg-text my-[3vh]" /><p className="text-[2.4vw] leading-snug font-medium">Typed or spoken answers are proposals the resident reviews</p></div>
      </div>
    </div>
  );
}
