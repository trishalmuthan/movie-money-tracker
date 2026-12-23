/** Whether things may move: not when the computer is set to reduce motion, or can't say. */
export const allowsMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: no-preference)').matches

/** How to scroll somewhere from code. */
export const scrollBehavior = (): ScrollBehavior => (allowsMotion() ? 'smooth' : 'auto')
