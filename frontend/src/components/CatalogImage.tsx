import { useState } from 'react'

type Props = { src?: string | null; alt: string; className?: string; eager?: boolean }

export default function CatalogImage({ src, alt, className = '', eager = false }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || failedSrc === src) {
    return <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--fm-panel)] p-3 text-center text-[var(--fm-muted)]"><span aria-hidden="true" className="text-3xl opacity-65">🔧</span><span className="text-xs font-medium">Foto pendiente</span></div>
  }
  return <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailedSrc(src)} className={className} />
}
