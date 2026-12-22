/** Light from a film's poster, thrown on the wall behind the page like a projector's spill. */
export function Glow({ url }: { url: string | null | undefined }) {
  if (!url) return null
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] overflow-hidden mask-b-from-20% mask-b-to-100%"
    >
      <img
        key={url}
        src={url}
        alt=""
        className="size-full scale-125 animate-glow object-cover opacity-30 blur-3xl saturate-150"
      />
    </div>
  )
}
