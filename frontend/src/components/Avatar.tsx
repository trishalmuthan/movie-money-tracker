/** Someone's initials on a coin. Decorative: their name is always written nearby. */
export function Avatar({ name, className = '' }: { name: string; className?: string }) {
  const words = name.trim().split(/\s+/)
  const initials = [words[0], ...(words.length > 1 ? [words.at(-1)!] : [])].map((word) => [...word][0])
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-velvet font-display leading-none font-bold text-screen uppercase ${className}`}
    >
      {initials.join('')}
    </span>
  )
}
