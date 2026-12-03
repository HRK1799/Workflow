// Reduce Motion: scrolling jumps instead of gliding when the reader asked their phone for less motion.
export const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
export const scrollBehavior = () => (reducedMotion() ? 'auto' : 'smooth');
