export default function Packet() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg text-text font-body">
      <h2 className="absolute left-[6vw] top-[8vh] font-display font-extrabold text-[5vw] leading-none tracking-tight">Reference packet</h2>
      <div className="absolute left-[6vw] top-[30vh] w-[46vw] flex flex-col gap-[5vh]">
        <p className="text-[2.6vw] leading-snug font-medium">PDF and JSON copies of the resident's answers</p>
        <p className="text-[2.6vw] leading-snug font-medium">Help copy answers into the official City portal</p>
      </div>
      <div className="absolute right-[6vw] top-[26vh] w-[34vw] h-[58vh] bg-text p-[2.4vw] flex flex-col justify-between">
        <div className="flex gap-[1.6vw]"><span className="font-mono text-[1.8vw] text-bg border-2 border-bg px-[1vw] py-[0.6vh]">PDF</span><span className="font-mono text-[1.8vw] text-bg border-2 border-bg px-[1vw] py-[0.6vh]">JSON</span></div>
        <p className="font-display font-extrabold text-[3.6vw] leading-[1] text-red border-[0.4vw] border-red p-[1.6vw] -rotate-3">Marked 'Reference only, not submitted'</p>
      </div>
    </div>
  );
}
