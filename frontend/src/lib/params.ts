/** The current query with some values set, or removed with null: a link target like "?year=2025&film=7". */
export function withParams(
  current: URLSearchParams,
  changes: Record<string, string | number | null>,
): string {
  const next = new URLSearchParams(current)
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) next.delete(name)
    else next.set(name, String(value))
  }
  return `?${next}`
}
