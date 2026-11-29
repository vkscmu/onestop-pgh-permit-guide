import { motion } from 'framer-motion';
import { usePhase, snap, ease, Eyebrow, fadeOut } from '../shared';
const TIMES = [300, 1100, 1900, 2700, 4300, 5100, 6000, 8300];
function Typed({ text, on }: { text: string; on: boolean }) {
  return <span>{text.split('').map((ch, i) => <motion.span key={i} initial={{ opacity: 0 }} animate={{ opacity: on ? 1 : 0 }} transition={{ delay: on ? i * 0.025 : 0, duration: 0.01 }}>{ch}</motion.span>)}</span>;
}
function Field({ label, value, on }: { label: string; value: string; on: boolean }) {
  return (
    <div style={{ marginBottom: '2.2vmin' }}>
      <div className="mono" style={{ fontSize: '1.9vmin', color: 'var(--mute)', textTransform: 'uppercase', letterSpacing: '.12em' }}>{label}</div>
      <div className="mono" style={{ fontSize: '3vmin', borderBottom: '0.35vmin solid var(--ink)', padding: '1vmin 0', minHeight: '4.4vmin', color: 'var(--ink)' }}><Typed text={value} on={on} /></div>
    </div>
  );
}
export function IntakeScene() {
  const p = usePhase(TIMES);
  const step2 = p >= 5;
  const steps = ['Contact', 'Project', 'Location', 'Scope'];
  return (
    <motion.div className="absolute inset-0" style={{ background: 'var(--ink)' }} initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ duration: 0.5, ease }} exit={fadeOut(0.35)}>
      <div className="absolute" style={{ left: '6%', top: '16%', width: '38%' }}>
        <Eyebrow color="var(--gold)">Guided intake</Eyebrow>
        <motion.div className="disp" style={{ fontSize: '10vmin', color: 'var(--paper)', marginTop: '2.5vmin' }} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, ...snap }}>Short steps.<br /><span style={{ color: 'var(--gold)' }}>Real examples.</span></motion.div>
        <motion.div style={{ fontSize: '3.2vmin', color: 'var(--paper)', opacity: .8, fontFamily: 'var(--font-display)', marginTop: '4vmin', lineHeight: 1.3 }} initial={{ opacity: 0 }} animate={{ opacity: p >= 2 ? .8 : 0 }}>Contact information first. Field-level help on every question.</motion.div>
      </div>
      <motion.div className="absolute" style={{ right: '6%', top: '10%', width: '46%', height: '80%', background: 'var(--paper)', borderRadius: '1.4vmin', padding: '4vmin', boxShadow: '0 3vmin 6vmin rgba(0,0,0,.35)' }}
        initial={{ x: '30%', opacity: 0, rotate: 2 }} animate={{ x: p >= 8 ? '-140%' : 0, opacity: p >= 8 ? 0 : 1, rotate: 0 }} transition={p >= 8 ? { duration: 0.6, ease } : { delay: 0.15, ...snap }}>
        <div className="flex" style={{ gap: '1.2vmin', marginBottom: '4vmin' }}>
          {steps.map((s, i) => {
            const active = (i === 0 && !step2) || (i === 1 && step2);
            const done = i === 0 && step2;
            return <div key={s} className="mono flex-1" style={{ fontSize: '1.9vmin', padding: '1.2vmin', textAlign: 'center', borderRadius: '0.8vmin', background: active ? 'var(--gold)' : done ? 'var(--ink)' : 'transparent', color: done ? 'var(--paper)' : 'var(--ink)', border: '0.3vmin solid var(--ink)', transition: 'background .3s' }}>{i + 1} · {s}</div>;
          })}
        </div>
        {!step2 ? (
          <>
            <Field label="Full name" value="Renata Okafor" on={p >= 1} />
            <Field label="Phone" value="412-555-0186" on={p >= 2} />
            <Field label="Email" value="renata.okafor@mail.com" on={p >= 3} />
            <Field label="Role" value="Property owner" on={p >= 4} />
          </>
        ) : (
          <>
            <Field label="Type of work" value="Fence" on={p >= 5} />
            <Field label="Describe the work" value="6 ft wood privacy fence, rear lot line" on={p >= 6} />
            <motion.div className="mono" style={{ fontSize: '2.4vmin', background: 'var(--ink)', color: 'var(--paper)', padding: '2vmin 2.4vmin', borderRadius: '1vmin', marginTop: '2vmin', borderLeft: '1vmin solid var(--gold)' }}
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: p >= 7 ? 1 : 0, y: p >= 7 ? 0 : 20 }} transition={snap}>
              Help · Say what, how tall, and where on the lot. Example: "4 ft chain-link along the side yard."
            </motion.div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
