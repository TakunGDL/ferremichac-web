import { useState } from 'react'

type BrandLogoProps = {
  compact?: boolean
  inverse?: boolean
}

function BrandLogo({
  compact = false,
  inverse = false,
}: BrandLogoProps) {
  const [imageFailed, setImageFailed] = useState(false)

  if (imageFailed) {
    return (
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-md bg-[var(--fm-accent)] font-display text-xl font-bold text-[var(--fm-on-accent)] shadow-[3px_3px_0_var(--fm-ink)]">
          FM
        </div>
        {!compact && (
          <div className="leading-none">
            <p
              className={
                inverse
                  ? 'font-display text-2xl font-bold tracking-tight text-white'
                  : 'font-display text-2xl font-bold tracking-tight text-[var(--fm-ink)]'
              }
            >
              FerreMichac
            </p>
            <p
              className={
                inverse
                  ? 'mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-white/60'
                  : 'mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--fm-muted)]'
              }
            >
              Ferretería y materiales
            </p>
          </div>
        )}
      </div>
    )
  }

  return (
    <img
      src="/ferremichac-logo.png"
      alt="FerreMichac"
      onError={() => setImageFailed(true)}
      className={
        compact
          ? 'h-12 w-auto max-w-32 object-contain'
          : 'h-14 w-auto max-w-48 object-contain sm:h-16 sm:max-w-56'
      }
    />
  )
}

export default BrandLogo
