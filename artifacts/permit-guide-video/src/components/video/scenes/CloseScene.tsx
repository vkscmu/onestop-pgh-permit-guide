import { motion } from 'framer-motion';
import { usePhase, snap, ease, Eyebrow } from '../shared';
const RULES = ['Typed AI help requires sign-in', 'AI usage logged as counts — never resident text', 'Pilot sign-ups by access code', 'Staff admin: codes, usage, pausing'];
const TIMES = [150, 650, 1150, 1650, 2700, 3400, 6500];
export function CloseScene() {
  const p = usePhase(TIMES);
  const mark = p >= 5;
  return (
    <motion.div className="absolute inset-0 grain" style={{ background: 'var(--ink)' }}>
      <motion.div className="absolute" style={{ left: '6%', top: '16%' }} animate={{ opacity: mark ? 0 : 1, y: mark ? -40 : 0 }} transition={{ duration: 0.4, ease }}>
        <Eyebrow color="var(--gold)">Pilot guardrails</Eyebrow>
        {RULES.map((r, i) => (
          <motion.div key={r} className="flex items-center" style={{ gap: '2.4vmin', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '5.4vmin', color: 'var(--paper)', marginTop: '3vmin' }}
            initial={{ x: -50, opacity: 0 }} animate={p >= i + 1 ? { x: 0, opacity: 1 } : {}} transition={snap}>
            <span className="mono" style={{ color: 'var(--gold)', fontSize: '3vmin' }}>0{i + 1}</span>{r}
          </motion.div>
        ))}
      </motion.div>
      {mark && (
        <div className="absolute inset-0 flex flex-col justify-center" style={{ paddingLeft: '6%' }}>
          <motion.div style={{ width: '24vmin', height: '2vmin', background: 'var(--gold)', originX: 0 }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, ease }} />
          <motion.div className="disp" style={{ fontSize: '20vmin', color: 'var(--paper)', marginTop: '3vmin' }} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={snap}>OneStop<span style={{ color: 'var(--gold)' }}>PGH</span></motion.div>
          <motion.div className="mono" style={{ fontSize: '3vmin', color: 'var(--paper)', opacity: .7, marginTop: '2vmin', letterSpacing: '.2em', textTransform: 'uppercase' }} initial={{ opacity: 0 }} animate={{ opacity: .7 }} transition={{ delay: 0.3 }}>Permit Practice Guide · prototype</motion.div>
          <motion.div className="disp" style={{ fontSize: '6.5vmin', color: 'var(--gold)', marginTop: '6vmin' }} initial={{ opacity: 0, y: 20 }} animate={p >= 6 ? { opacity: 1, y: 0 } : {}} transition={snap}>Practice here. File with the City.</motion.div>
        </div>
      )}
      <motion.div className="absolute inset-0" style={{ background: 'var(--gold)' }} initial={{ y: '100%' }} animate={{ y: p >= 7 ? '0%' : '100%' }} transition={{ duration: 0.6, ease }} />
    </motion.div>
  );
}
