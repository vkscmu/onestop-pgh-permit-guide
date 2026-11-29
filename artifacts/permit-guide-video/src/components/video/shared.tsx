import { useMemo, useState } from 'react';
import { useSceneTimer } from '@/lib/video';

export function usePhase(times: number[]) {
  const [p, setP] = useState(0);
  const events = useMemo(() => times.map((t, i) => ({ time: t, callback: () => setP(i + 1) })), [times.join(',')]); // eslint-disable-line
  useSceneTimer(events);
  return p;
}
export const snap = { type: 'spring', stiffness: 320, damping: 28 } as const;
export const ease = [0.7, 0, 0.2, 1] as const;
export function Eyebrow({ children, color = 'var(--ink)' }: { children: React.ReactNode; color?: string }) {
  return <div className="mono" style={{ fontSize: '2vmin', textTransform: 'uppercase', color, letterSpacing: '0.18em', fontWeight: 500 }}>{children}</div>;
}
import type { TargetAndTransition } from 'framer-motion';
export function fadeOut(duration: number, delay = 0): TargetAndTransition {
  return { opacity: 0, transition: { duration, delay } } as TargetAndTransition;
}
