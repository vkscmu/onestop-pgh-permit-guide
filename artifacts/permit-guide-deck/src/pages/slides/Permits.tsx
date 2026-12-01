export default function Permits() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-primary text-bg font-body">
      <div className="absolute left-[6vw] top-[8vh] font-mono text-[1.5vw] tracking-[0.12em] uppercase text-accent">Five practice paths</div>
      <h2 className="absolute left-[6vw] top-[14vh] font-display font-extrabold text-[5vw] leading-none tracking-tight">What residents can practice</h2>
      <div className="absolute left-[6vw] right-[6vw] bottom-[10vh] grid grid-cols-5 gap-[1.6vw]">
        <div className="bg-bg text-text h-[42vh] p-[1.6vw] flex flex-col justify-end"><p className="font-display font-extrabold text-[2.8vw] leading-none">EZ Building</p></div>
        <div className="bg-bg text-text h-[42vh] p-[1.6vw] flex flex-col justify-end"><p className="font-display font-extrabold text-[2.8vw] leading-none">Right-of-way</p></div>
        <div className="bg-bg text-text h-[42vh] p-[1.6vw] flex flex-col justify-end"><p className="font-display font-extrabold text-[2.8vw] leading-none">EZ Mechanical</p></div>
        <div className="bg-bg text-text h-[42vh] p-[1.6vw] flex flex-col justify-end"><p className="font-display font-extrabold text-[2.8vw] leading-none">EZ Electrical</p></div>
        <div className="bg-accent text-text h-[42vh] p-[1.6vw] flex flex-col justify-end"><p className="font-display font-extrabold text-[2.6vw] leading-none">'Do I need a permit?' screening</p></div>
      </div>
    </div>
  );
}
