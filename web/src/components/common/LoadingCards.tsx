interface LoadingCardsProps {
  count?: number
  label?: string
}

export function LoadingCards({ count = 3, label = 'Loading records' }: LoadingCardsProps) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-surface"
        >
          <div className="h-4 w-1/3 rounded bg-hover" />
          <div className="mt-3 h-3 w-2/3 rounded bg-surface-subtle" />
          <div className="mt-2 h-3 w-1/2 rounded bg-surface-subtle" />
        </div>
      ))}
    </div>
  )
}
