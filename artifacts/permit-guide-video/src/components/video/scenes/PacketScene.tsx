import { motion } from 'framer-motion';
import { usePhase, snap, Eyebrow, fadeOut } from '../shared';
const TIMES = [200, 1000, 2400, 3800, 5400, 8600];
const LINES = ['Applicant · Renata Okafor', 'Work type · Fence', 'Height · 6 ft', 'Location · rear lot line', 'Attachments · site-plan.pdf (name only)'];
export function PacketScene() {
  const p = usePhase(TIMES);
  return (
    <motion.div className="absolute inset-0 grain" style={{ background: 'var(--gold)' }} exit={fadeOut(0.35)}>
      <div className="absolute" style={{ left: '6%', top: '12%', width: '42%' }}>
        <Eyebrow>Reference downloads · PDF + JSON</Eyebrow>
        <div className="disp" style={{ fontSize: '9vmin', color: 'var(--ink)', marginTop: '2vmin' }}>Copy your own answers into the official portal.</div>
        <motion.div style={{ fontFamily: 'var(--font-display)', fontSize: '3.1vmin', color: 'var(--ink)', marginTop: '4vmin', lineHeight: 1.3 }} initial={{ opacity: 0 }} animate={{ opacity: p >= 4 ? 1 : 0 }}>
          Available even mid-step. Metadata only — no file bytes, private paths or account IDs.
        </motion.div>
      </div>
      <div className="absolute" style={{ right: '7%', top: '12%', width: '40%', height: '76%' }}>
        <motion.div className="absolute mono" style={{ inset: 0, background: 'var(--ink)', color: 'var(--gold)', borderRadius: '1.2vmin', padding: '3vmin', fontSize: '2.2vmin', lineHeight: 1.6 }}
          initial={{ rotate: 0, x: 0, opacity: 0 }} animate={p >= 2 ? { rotate: 6, x: '8%', y: '-3%', opacity: 1 } : {}} transition={snap}>
          {'{\n  "workflow": "ez-building",\n  "portal_import": "unconfirmed",\n  "submitted": false\n}'.split('\n').map((l, i) => <div key={i} style={{ whiteSpace: 'pre' }}>{l}</div>)}
        </motion.div>
        <motion.div className="absolute" style={{ inset: 0, background: 'var(--paper)', borderRadius: '1.2vmin', padding: '4vmin', boxShadow: '0 2vmin 5vmin rgba(27,31,42,.3)' }}
          initial={{ y: '40%', opacity: 0, rotate: -4 }} animate={p >= 1 ? { y: 0, opacity: 1, rotate: -2 } : {}} transition={snap}>
          <div className="mono" style={{ fontSize: '1.9vmin', color: 'var(--mute)', letterSpacing: '.14em' }}>EZ BUILDING · REFERENCE PACKET</div>
          <div className="disp" style={{ fontSize: '5vmin', color: 'var(--ink)', margin: '1.5vmin 0 3vmin' }}>Fence — 2417 Wylie Ave</div>
          {LINES.map((l, i) => (
            <motion.div key={l} className="mono" style={{ fontSize: '2.3vmin', color: 'var(--ink)', borderBottom: '0.2vmin solid rgba(27,31,42,.2)', padding: '1.3vmin 0' }}
              initial={{ opacity: 0 }} animate={{ opacity: p >= 1 ? 1 : 0 }} transition={{ delay: 0.2 + i * 0.12 }}>{l}</motion.div>
          ))}
          <motion.div className="absolute mono" style={{ left: '8%', bottom: '14%', border: '0.6vmin solid var(--stamp)', color: 'var(--stamp)', fontSize: '3.2vmin', fontWeight: 600, padding: '1.4vmin 2.4vmin', rotate: -9, background: 'rgba(243,238,227,.85)' }}
            initial={{ scale: 2.6, opacity: 0 }} animate={p >= 3 ? { scale: 1, opacity: 1 } : {}} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
            REFERENCE ONLY · NOT SUBMITTED
          </motion.div>
        </motion.div>
      </div>
      <motion.div className="absolute mono" style={{ left: '6%', bottom: '8%', fontSize: '2.2vmin', color: 'var(--ink)' }} initial={{ opacity: 0 }} animate={{ opacity: p >= 5 ? 1 : 0 }}>
        Downloading does not submit, pay, verify licenses or accept attestations.
      </motion.div>
      <motion.div className="absolute inset-0" style={{ background: 'var(--ink)' }} initial={{ y: '-100%' }} animate={{ y: p >= 6 ? '0%' : '-100%' }} transition={{ duration: 0.55, ease: [0.7, 0, 0.2, 1] }} />
    </motion.div>
  );
}
