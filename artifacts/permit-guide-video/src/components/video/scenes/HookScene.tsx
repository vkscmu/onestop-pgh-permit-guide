import { motion } from 'framer-motion';
import { usePhase, snap, ease, Eyebrow } from '../shared';
const WORDS = ['Fence.', 'Curb cut.', 'Furnace.', 'Panel.'];
const TIMES = [80, 580, 1080, 1580, 2300, 4300];
export function HookScene() {
  const p = usePhase(TIMES);
  return (
    <motion.div className="absolute inset-0 grain" style={{ background: 'var(--gold)' }} initial={{ opacity: 1 }} exit={{ opacity: 1 }}>
      <div className="absolute" style={{ top: '7%', left: '6%' }}><Eyebrow>Pittsburgh · residential permits</Eyebrow></div>
      <div className="absolute inset-0 flex items-center" style={{ paddingLeft: '6%' }}>
        {WORDS.map((w, i) => p === i + 1 && (
          <motion.div key={w} className="disp absolute" style={{ fontSize: '28vmin', color: 'var(--ink)' }}
            initial={{ y: '40%', opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={snap}>{w}</motion.div>
        ))}
      </div>
      <div className="absolute mono" style={{ bottom: '8%', left: '6%', fontSize: '2.6vmin', color: 'var(--ink)' }}>
        {WORDS.slice(0, Math.min(p, 4)).map((w) => <span key={w} style={{ marginRight: '3vmin' }}>[{w.replace('.', '')}]</span>)}
      </div>
      <motion.div className="absolute inset-x-0 bottom-0 flex flex-col justify-center" style={{ background: 'var(--ink)', paddingLeft: '6%', height: '100%' }}
        initial={{ y: '100%' }} animate={{ y: p >= 5 ? '0%' : '100%' }} transition={{ duration: 0.55, ease }}>
        <motion.div initial={{ opacity: 0, y: 40 }} animate={p >= 5 ? { opacity: 1, y: 0 } : {}} transition={{ delay: 0.25, ...snap }}>
          <Eyebrow color="var(--gold)">OneStopPGH · Permit Practice Guide</Eyebrow>
          <div className="disp" style={{ fontSize: '13vmin', color: 'var(--paper)', marginTop: '3vmin' }}>Practice the<br /><span style={{ color: 'var(--gold)' }}>permit first.</span></div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
