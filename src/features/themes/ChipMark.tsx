// Small mark at the start of a chip: tick (on), dash (some) or dot (off), in the theme colour. Decorative only.
export type MarkKind = 'tick' | 'dash' | 'dot'

export function ChipMark({ kind, color }: { kind: MarkKind; color: string }) {
  if (kind === 'dot') {
    return (
      <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      </span>
    )
  }
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d={kind === 'tick' ? 'M5 12l5 5L20 7' : 'M6 12h12'} />
    </svg>
  )
}
