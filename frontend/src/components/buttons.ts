// Button looks, by role. Brass is reserved for the one primary action on a screen.
// Easing between states is set for every control at once, in index.css.
export const primaryButton =
  'rounded-md bg-brass px-5 py-2 font-semibold text-house hover:shadow-glow hover:brightness-110 active:scale-97 disabled:opacity-60'
export const secondaryButton =
  'rounded-md border border-line px-4 py-1.5 text-sm text-screen hover:border-brass/60 hover:bg-brass/10 hover:shadow-glow-soft active:scale-97 disabled:opacity-60'
export const dangerButton =
  'rounded-md bg-warn/15 px-4 py-1.5 text-sm text-warn hover:bg-warn hover:text-house hover:shadow-glow-warn active:scale-97 disabled:opacity-60'
export const quietButton =
  'rounded-md px-2.5 py-1.5 text-sm text-dim hover:bg-screen/8 hover:text-screen active:scale-97'
/** Asks to delete something: quiet until you reach for it, then red. */
export const deleteButton =
  'group/delete rounded-md px-2.5 py-1.5 text-sm text-dim hover:bg-warn/15 hover:text-warn hover:shadow-glow-warn active:scale-97'

/** Anything you type or pick a value in. */
export const inputLook =
  'rounded-md border border-line bg-house-raised px-3 py-2 text-screen outline-none placeholder:text-dim/70 hover:border-brass/50 focus:border-brass focus:shadow-glow-soft focus:ring-1 focus:ring-brass aria-invalid:border-warn'
