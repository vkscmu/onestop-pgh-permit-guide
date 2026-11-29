import { motion } from 'framer-motion';
import { usePhase, snap, ease, Eyebrow, fadeOut } from '../shared';
const TIMES = [200, 1300, 3000, 4600, 6300, 8400];
const BARS = Array.from({ length: 28 }, (_, i) => 0.25 + Math.abs(Math.sin(i * 1.7) * 0.75));
export function VoiceScene() {
  const p = usePhase(TIMES);
  const talking = p >= 1 && p < 3;
  return (
    <motion.div className="absolute inset-0 grain" style={{ background: 'var(--steel)' }} initial={{ clipPath: 'circle(0% at 70% 50%)' }} animate={{ clipPath: 'circle(150% at 70% 50%)' }} transition={{ duration: 0.7, ease }} exit={fadeOut(0.3, 0.2)}>
      <div className="absolute" style={{ left: '6%', top: '12%' }}>
        <Eyebrow color="var(--gold)">Voice help</Eyebrow>
        <div className="disp" style={{ fontSize: '9vmin', color: 'var(--paper)', marginTop: '2vmin' }}>Spoken answers<br />are <span style={{ color: 'var(--gold)' }}>proposals.</span></div>
      </div>
      <div className="absolute flex items-center" style={{ left: '6%', bottom: '18%', gap: '0.9vmin', height: '16vmin' }}>
        {BARS.map((h, i) => (
          <motion.div key={i} style={{ width: '1.1vmin', height: '16vmin', background: 'var(--gold)', borderRadius: '1vmin', originY: 0.5 }}
            animate={{ scaleY: talking ? [h * 0.3, h, h * 0.5, h * 0.9] : 0.08 }} transition={{ duration: 0.6, repeat: talking ? Infinity : 0, repeatType: 'mirror', delay: i * 0.02 }} />
        ))}
      </div>
      <motion.div className="absolute mono" style={{ left: '6%', bottom: '10%', fontSize: '2.8vmin', color: 'var(--paper)', opacity: .85 }}
        initial={{ opacity: 0 }} animate={{ opacity: p >= 2 ? 0.85 : 0 }}>“we'd start… march fourteenth, twenty twenty-five”</motion.div>
      <div className="absolute flex flex-col" style={{ right: '6%', top: '14%', width: '40%', gap: '2.4vmin' }}>
        <motion.div style={{ background: 'var(--paper)', padding: '3vmin', borderRadius: '1.2vmin' }} initial={{ x: 80, opacity: 0 }} animate={p >= 3 ? { x: 0, opacity: 1 } : {}} transition={snap}>
          <div className="mono" style={{ fontSize: '1.9vmin', color: 'var(--mute)', letterSpacing: '.14em' }}>PROPOSED · START DATE</div>
          <div className="disp" style={{ fontSize: '7vmin', color: 'var(--ink)', marginTop: '1vmin' }}>03 / 14 / 2025</div>
        </motion.div>
        <motion.div className="mono" style={{ background: 'var(--ink)', color: 'var(--paper)', padding: '2.6vmin 3vmin', borderRadius: '1.2vmin', fontSize: '2.8vmin' }} initial={{ x: 80, opacity: 0 }} animate={p >= 4 ? { x: 0, opacity: 1 } : {}} transition={snap}>
          Readback: Friday, March 14, 2025 — is that right?
        </motion.div>
        <motion.div className="flex items-center" style={{ gap: '2vmin', fontSize: '3vmin', color: 'var(--ink)', background: 'var(--gold)', padding: '2.2vmin 3vmin', borderRadius: '1.2vmin', fontFamily: 'var(--font-display)', fontWeight: 600 }}
          initial={{ scale: 0.6, opacity: 0 }} animate={p >= 5 ? { scale: 1, opacity: 1 } : {}} transition={snap}>
          <span className="mono" style={{ fontSize: '3.4vmin' }}>✓</span> Resident confirms before anything fills a field.
        </motion.div>
      </div>
      <motion.div className="absolute inset-0" style={{ background: 'var(--paper)' }} initial={{ y: '100%' }} animate={{ y: p >= 6 ? '0%' : '100%' }} transition={{ duration: 0.6, ease }} />
    </motion.div>
  );
}
