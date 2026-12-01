export default function Cover() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <div className="absolute right-0 top-0 h-full w-[38vw] bg-accent" />
      <div className="absolute right-[6vw] top-[8vh] font-mono text-[1.5vw] tracking-[0.12em] uppercase text-text">City of Pittsburgh · Practice</div>
      <div className="absolute left-[6vw] bottom-[14vh] w-[70vw]">
        <h1 className="font-display font-extrabold text-[11vw] leading-[0.9] tracking-tighter text-text">OneStop<span className="text-primary">PGH</span></h1>
        <p className="mt-[4vh] text-[2.6vw] font-medium text-text [text-wrap:balance] max-w-[50vw]">A practice guide for Pittsburgh permit applications</p>
      </div>
      <div className="absolute left-[6vw] top-[8vh] h-[1.2vh] w-[8vw] bg-red" />
    </div>
  );
}
