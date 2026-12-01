const base = import.meta.env.BASE_URL;
export default function Practice() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <img src={`${base}practice-form.jpg`} crossOrigin="anonymous" alt="A blank form stamped practice only" className="absolute right-0 top-0 h-full w-[46vw] object-cover" />
      <div className="absolute left-[6vw] top-[8vh] w-[42vw]">
        <h2 className="font-display font-extrabold text-[5vw] leading-[0.95] tracking-tight">Practice before you file</h2>
        <div className="mt-[7vh] flex flex-col gap-[4vh]">
          <p className="text-[2.4vw] leading-snug pl-[1.6vw] border-l-[0.5vw] border-primary">A simulator of the City's application steps</p>
          <p className="text-[2.4vw] leading-snug pl-[1.6vw] border-l-[0.5vw] border-red font-semibold">Nothing is filed, paid, verified or approved here</p>
          <p className="text-[2.4vw] leading-snug pl-[1.6vw] border-l-[0.5vw] border-accent">Residents rehearse, then file with the City</p>
        </div>
      </div>
    </div>
  );
}
