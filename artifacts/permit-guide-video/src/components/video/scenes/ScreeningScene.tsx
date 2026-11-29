import { motion } from 'framer-motion';
import { usePhase, snap, ease, Eyebrow, fadeOut } from '../shared';
const NODES = ['Inside City of Pittsburgh?', 'Residential scope', 'Special cases', 'Combine per work item'];
const TIMES = [300, 1200, 2100, 3000, 3900, 5400, 6600, 8500];
export function ScreeningScene() {
  const p = usePhase(TIMES);
  return (
    <motion.div className="absolute inset-0 grain" style={{ background: 'var(--paper)' }} exit={fadeOut(0.3, 0.25)}>
      <div className="absolute" style={{ left: '6%', top: '10%' }}>
        <Eyebrow color="var(--steel)">Permit-need screening</Eyebrow>
        <motion.div className="disp" style={{ fontSize: '10vmin', color: 'var(--ink)', marginTop: '2vmin' }} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={snap}>Do I need a permit?</motion.div>
      </div>
      <div className="absolute flex items-center" style={{ left: '6%', right: '6%', top: '44%', gap: '0' }}>
        {NODES.map((n, i) => (
          <div key={n} className="flex items-center" style={{ flex: i < 3 ? 1.35 : 1 }}>
            <motion.div className="mono" style={{ fontSize: '2.5vmin', padding: '2.4vmin 2vmin', border: '0.4vmin solid var(--ink)', borderRadius: '1vmin', background: i === 3 ? 'var(--gold)' : 'var(--paper)', color: 'var(--ink)', width: '27vmin', minHeight: '13vmin', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
              initial={{ y: 30, opacity: 0 }} animate={p >= i + 1 ? { y: 0, opacity: 1 } : {}} transition={snap}>
              <span style={{ color: 'var(--stamp)', fontSize: '1.9vmin' }}>0{i + 1}</span>{n}
            </motion.div>
            {i < 3 && <motion.div style={{ flex: 1, height: '0.4vmin', background: 'var(--ink)', originX: 0 }} initial={{ scaleX: 0 }} animate={{ scaleX: p >= i + 2 ? 1 : 0 }} transition={{ duration: 0.4, ease }} />}
          </div>
        ))}
      </div>
      <motion.div className="absolute" style={{ left: '6%', bottom: '10%', width: '50%', fontFamily: 'var(--font-display)', fontSize: '3.2vmin', color: 'var(--ink)', lineHeight: 1.3, borderLeft: '0.8vmin solid var(--stamp)', paddingLeft: '2.5vmin' }}
        initial={{ opacity: 0, x: -30 }} animate={p >= 6 ? { opacity: 1, x: 0 } : {}} transition={snap}>
        A “Pittsburgh” mailing address doesn't prove City jurisdiction. County parcel matches keep their municipality labels.
      </motion.div>
      <motion.div className="absolute mono" style={{ right: '6%', bottom: '10%', width: '32%', fontSize: '2.3vmin', color: 'var(--paper)', background: 'var(--steel)', padding: '2.2vmin 2.6vmin', borderRadius: '1vmin', lineHeight: 1.4 }}
        initial={{ opacity: 0, y: 30 }} animate={p >= 7 ? { opacity: 1, y: 0 } : {}} transition={snap}>
        Possible exemption → City's “Work Not Requiring a Permit” page. Gaps → referred to the City.
      </motion.div>
      <motion.div className="absolute inset-0" style={{ background: 'var(--gold)' }} initial={{ x: '-100%' }} animate={{ x: p >= 8 ? '0%' : '-100%' }} transition={{ duration: 0.6, ease }} />
    </motion.div>
  );
}
