import { motion } from 'framer-motion';
import { usePhase, snap, ease, Eyebrow, fadeOut } from '../shared';
const CHIPS = ['EZ Building', 'Right-of-way', 'EZ Mechanical', 'EZ Electrical', '+ 6 newer workflows'];
const TIMES = [200, 1400, 2000, 2600, 3200, 3800, 5600, 8400];
export function RehearseScene() {
  const p = usePhase(TIMES);
  return (
    <motion.div className="absolute inset-0 grain" style={{ background: 'var(--paper)' }}
      initial={{ clipPath: 'inset(0 0 0 0)' }} exit={fadeOut(0.3, 0.3)}>
      <motion.div className="absolute" style={{ left: '6%', top: '14%' }} initial={{ opacity: 0, x: -60 }} animate={{ opacity: 1, x: 0 }} transition={snap}>
        <Eyebrow color="var(--steel)">What it is</Eyebrow>
        <div className="disp" style={{ fontSize: '21vmin', color: 'var(--ink)', marginTop: '2vmin' }}>Rehearse.</div>
        <motion.div style={{ fontSize: '3.4vmin', fontFamily: 'var(--font-display)', color: 'var(--ink)', maxWidth: '62vmin', marginTop: '3vmin', lineHeight: 1.3 }}
          initial={{ opacity: 0 }} animate={{ opacity: p >= 1 ? 1 : 0 }}>
          Residents walk through a City permit application with typed and voice help — before they open the real portal.
        </motion.div>
      </motion.div>
      <div className="absolute flex flex-col" style={{ right: '6%', top: '12%', gap: '1.8vmin', width: '40%' }}>
        {CHIPS.map((c, i) => (
          <motion.div key={c} className="mono flex items-center justify-between"
            style={{ fontSize: '3.2vmin', padding: '2.2vmin 3vmin', background: i === 4 ? 'transparent' : 'var(--ink)', color: i === 4 ? 'var(--ink)' : 'var(--paper)', border: '0.4vmin solid var(--ink)', borderRadius: '1vmin' }}
            initial={{ y: -40, opacity: 0 }} animate={p >= i + 2 ? { y: 0, opacity: 1, x: p >= 8 ? '120%' : 0 } : {}} transition={p >= 8 ? { duration: 0.5, ease, delay: i * 0.05 } : snap}>
            <span>{c}</span><span style={{ color: 'var(--gold)' }}>{i < 4 ? `0${i + 1}` : ''}</span>
          </motion.div>
        ))}
      </div>
      <motion.div className="absolute mono" style={{ left: '6%', bottom: '9%', fontSize: '3vmin', color: 'var(--paper)', background: 'var(--stamp)', padding: '1.4vmin 2.4vmin' }}
        initial={{ scaleX: 0, originX: 0 }} animate={{ scaleX: p >= 7 ? 1 : 0 }} transition={{ duration: 0.45, ease }}>
        Nothing is filed, paid, verified or approved here.
      </motion.div>
    </motion.div>
  );
}
