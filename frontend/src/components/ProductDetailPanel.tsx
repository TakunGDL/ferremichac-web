import { useEffect, useMemo, useState } from 'react'
import type { AddCartItem } from '../lib/cart'
import type {
  ProductDetail,
  VariantDetail,
} from '../lib/ferremichacApi'

type ProductDetailPanelProps = {
  product: ProductDetail
  onClose: () => void
  onAddToCart: (item: AddCartItem) => void
}

const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
})

function variantLabel(variant: VariantDetail) {
  const values = Object.values(variant.attributes).filter(Boolean)

  if (values.length > 0) {
    return values.join(' · ')
  }

  return variant.sku ? `SKU ${variant.sku}` : 'Presentación estándar'
}

function descriptionToText(description: string | null) {
  if (!description) {
    return null
  }

  const parser = new DOMParser()
  const document = parser.parseFromString(description, 'text/html')

  return document.body.textContent?.trim() || null
}

function ProductDetailPanel({
  product,
  onClose,
  onAddToCart,
}: ProductDetailPanelProps) {
  const [selectedVariantId, setSelectedVariantId] = useState(
    product.variants[0]?.id ?? '',
  )
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  const [selectedImageId, setSelectedImageId] = useState(
    product.images[0]?.id ?? '',
  )

  useEffect(() => {
    setSelectedVariantId(product.variants[0]?.id ?? '')
    setSelectedImageId(product.images[0]?.id ?? '')
    setQuantity(1)
    setAdded(false)
  }, [product.id, product.images, product.variants])

  const selectedVariant = useMemo(
    () =>
      product.variants.find(
        (variant) => variant.id === selectedVariantId,
      ) ?? product.variants[0],
    [product.variants, selectedVariantId],
  )

  const descriptionText = useMemo(
    () => descriptionToText(product.description),
    [product.description],
  )

  const selectedImage = useMemo(
    () =>
      product.images.find((image) => image.id === selectedImageId) ??
      product.images[0] ??
      null,
    [product.images, selectedImageId],
  )

  useEffect(() => {
    setQuantity(1)
    setAdded(false)

    const variantImage =
      product.images.find(
        (image) => image.variantId === selectedVariantId,
      ) ?? product.images[0]

    setSelectedImageId(variantImage?.id ?? '')
  }, [product.images, selectedVariantId])

  if (!selectedVariant) {
    return (
      <section
        id="producto"
        className="mt-16 rounded-xl border border-[var(--fm-line)] bg-[var(--fm-surface)] p-7"
      >
        <p className="font-semibold text-[var(--fm-text)]">
          Este producto no tiene variantes activas disponibles.
        </p>
      </section>
    )
  }

  const salePrice =
    selectedVariant.promotionalPrice ?? selectedVariant.price
  const hasPromotion =
    selectedVariant.promotionalPrice !== null &&
    selectedVariant.price !== null &&
    selectedVariant.promotionalPrice < selectedVariant.price
  const inStock = selectedVariant.stock > 0
  const canAddToCart = inStock && salePrice !== null && salePrice > 0
  const attributeEntries = Object.entries(selectedVariant.attributes)
  const whatsappMessage = encodeURIComponent(
    `Hola, quiero consultar este producto de FerreMichac: ${product.name} — ${window.location.href}`,
  )
  const whatsappUrl = `https://wa.me/523348860410?text=${whatsappMessage}`

  function addSelectedVariant() {
    if (!canAddToCart || salePrice === null) {
      return
    }

    onAddToCart({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      brand: product.brand,
      variantId: selectedVariant.id,
      sku: selectedVariant.sku,
      attributes: selectedVariant.attributes,
      unitPrice: salePrice,
      quantity,
      stock: selectedVariant.stock,
    })

    setAdded(true)
  }

  return (
    <section
      id="producto"
      className="mt-16 scroll-mt-28 overflow-hidden rounded-xl border border-[var(--fm-line)] bg-[var(--fm-surface)] shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--fm-line)] bg-[var(--fm-panel)] px-6 py-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--fm-accent-deep)]">
            Ficha de producto
          </p>
          <p className="mt-1 text-sm text-[var(--fm-muted)]">
            Información en tiempo real desde FerreMichac.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-[var(--fm-line)] bg-[var(--fm-surface)] px-4 py-2 text-sm font-bold text-[var(--fm-text)] hover:border-[var(--fm-accent)]"
        >
          Volver al catálogo
        </button>
      </div>

      <div className="grid gap-0 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="border-b border-[var(--fm-line)] bg-[var(--fm-panel)] p-5 lg:border-b-0 lg:border-r">
          <div className="flex min-h-80 items-center justify-center overflow-hidden rounded-xl bg-white">
            {selectedImage ? (
              <img
                src={selectedImage.url}
                alt={selectedImage.altText ?? product.name}
                className="max-h-[28rem] w-full object-contain p-5"
              />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center rounded-2xl border-2 border-dashed border-[var(--fm-line)] bg-[var(--fm-surface)] text-6xl">
                🔧
              </div>
            )}
          </div>

          {product.images.length > 1 && (
            <div className="mt-4 grid grid-cols-4 gap-2">
              {product.images.slice(0, 8).map((image) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => setSelectedImageId(image.id)}
                  className={
                    selectedImage?.id === image.id
                      ? 'aspect-square overflow-hidden rounded-md border-2 border-[var(--fm-accent)] bg-white'
                      : 'aspect-square overflow-hidden rounded-md border border-[var(--fm-line)] bg-white'
                  }
                >
                  <img
                    src={image.url}
                    alt={image.altText ?? product.name}
                    loading="lazy"
                    className="h-full w-full object-contain p-1"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 sm:p-8">
          {product.brand && (
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--fm-accent-deep)]">
              {product.brand}
            </p>
          )}

          <h2 className="mt-2 font-display text-4xl font-bold tracking-tight text-[var(--fm-ink)]">
            {product.name}
          </h2>

          {descriptionText && (
            <p className="mt-5 max-w-3xl whitespace-pre-line text-sm leading-7 text-[var(--fm-text)]">
              {descriptionText}
            </p>
          )}

          <div className="mt-7 flex flex-wrap items-end gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--fm-muted)]">
                Precio
              </p>
              <div className="mt-1 flex items-baseline gap-3">
                <p className="font-display text-4xl font-bold text-[var(--fm-ink)]">
                  {salePrice === null
                    ? 'Por confirmar'
                    : currencyFormatter.format(salePrice)}
                </p>

                {hasPromotion && selectedVariant.price !== null && (
                  <span className="text-sm font-semibold text-[var(--fm-muted)] line-through">
                    {currencyFormatter.format(selectedVariant.price)}
                  </span>
                )}
              </div>
            </div>

            <span
              className={
                inStock
                  ? 'rounded-full bg-green-50 px-3 py-1.5 text-sm font-bold text-[var(--fm-success)]'
                  : 'rounded-full bg-gray-100 px-3 py-1.5 text-sm font-bold text-[var(--fm-muted)]'
              }
            >
              {inStock
                ? `${selectedVariant.stock} en existencia`
                : 'Sin existencia'}
            </span>

            {product.freeShipping && (
              <span className="rounded-full bg-[var(--fm-accent-soft)] px-3 py-1.5 text-sm font-bold text-[var(--fm-accent-deep)]">
                Envío gratis
              </span>
            )}
          </div>

          {product.variants.length > 1 && (
            <div className="mt-8">
              <p className="text-sm font-bold text-[var(--fm-ink)]">
                Elige una variante
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {product.variants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    className={
                      selectedVariant.id === variant.id
                        ? 'rounded-md border-2 border-[var(--fm-accent-deep)] bg-[var(--fm-accent)] px-4 py-2.5 text-sm font-bold text-[var(--fm-on-accent)]'
                        : 'rounded-md border-2 border-[var(--fm-line)] bg-[var(--fm-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--fm-text)] hover:border-[var(--fm-accent)]'
                    }
                  >
                    {variantLabel(variant)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <dl className="mt-8 grid gap-4 border-t border-[var(--fm-line)] pt-6 sm:grid-cols-2">
            {attributeEntries.map(([key, value]) => (
              <div key={key}>
                <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
                  {key}
                </dt>
                <dd className="mt-1 font-semibold text-[var(--fm-ink)]">
                  {value}
                </dd>
              </div>
            ))}

            <div>
              <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
                SKU
              </dt>
              <dd className="mt-1 font-semibold text-[var(--fm-ink)]">
                {selectedVariant.sku ?? 'Pendiente de asignar'}
              </dd>
            </div>

            {selectedVariant.barcode && (
              <div>
                <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
                  Código de barras
                </dt>
                <dd className="mt-1 font-semibold text-[var(--fm-ink)]">
                  {selectedVariant.barcode}
                </dd>
              </div>
            )}
          </dl>

          <div className="mt-8 rounded-lg border border-[var(--fm-line)] bg-[var(--fm-panel)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
                  Cantidad
                </p>
                <div className="mt-2 inline-flex items-center rounded-md border border-[var(--fm-line)] bg-white">
                  <button
                    type="button"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                    className="h-10 w-10 font-bold text-[var(--fm-text)] disabled:opacity-30"
                  >
                    −
                  </button>
                  <span className="min-w-12 text-center font-bold text-[var(--fm-ink)]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={!inStock || quantity >= selectedVariant.stock}
                    onClick={() =>
                      setQuantity((current) =>
                        Math.min(selectedVariant.stock, current + 1),
                      )
                    }
                    className="h-10 w-10 font-bold text-[var(--fm-text)] disabled:opacity-30"
                  >
                    +
                  </button>
                </div>
              </div>

              {salePrice !== null && (
                <div className="text-right">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--fm-muted)]">
                    Total
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-[var(--fm-ink)]">
                    {currencyFormatter.format(salePrice * quantity)}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!canAddToCart}
              onClick={addSelectedVariant}
              className="rounded-md bg-[var(--fm-ink)] px-5 py-3.5 font-bold text-white transition hover:bg-[var(--fm-text)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {added ? 'Agregado al carrito ✓' : 'Agregar al carrito'}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-md bg-[var(--fm-accent)] px-5 py-3.5 font-bold text-[var(--fm-on-accent)] hover:bg-[var(--fm-accent-deep)] hover:text-white"
            >
              Consultar por WhatsApp
            </a>
          </div>

          {!inStock && (
            <p className="mt-3 text-sm font-medium text-[var(--fm-muted)]">
              No se puede agregar esta variante porque actualmente no tiene existencia.
            </p>
          )}

          {inStock && (salePrice === null || salePrice <= 0) && (
            <p className="mt-3 text-sm font-medium text-[var(--fm-muted)]">
              El precio de esta variante está pendiente de confirmar antes de agregarla al carrito.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

export default ProductDetailPanel
