import type { ProductDetail } from './ferremichacApi'

const SITE_URL = (
  import.meta.env.VITE_PUBLIC_SITE_URL?.trim() ||
  'https://ferremichac.com'
).replace(/\/$/, '').replace(/^https?:\/\/www\.ferremichac\.com(?=\/|$)/i, 'https://ferremichac.com')

const DEFAULT_TITLE = 'FerreMichac | Ferretería y materiales'
const DEFAULT_DESCRIPTION =
  'Herramientas, materiales, plomería, electricidad y pintura con atención cercana, compra práctica y soluciones para cada proyecto.'
const DEFAULT_IMAGE = `${SITE_URL}/ferremichac-logo.png`
const JSON_LD_ID = 'ferremichac-seo-jsonld'

function htmlToText(value: string | null) {
  if (!value) {
    return ''
  }

  const parser = new DOMParser()
  const parsed = parser.parseFromString(value, 'text/html')

  return parsed.body.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

function truncate(value: string, maxLength = 160) {
  if (value.length <= maxLength) {
    return value
  }

  return `${value.slice(0, maxLength - 1).trimEnd()}…`
}

function absoluteUrl(value: string) {
  try {
    return new URL(value, SITE_URL).toString()
  } catch {
    return value
  }
}

function setMeta(
  selector: string,
  attribute: 'name' | 'property',
  key: string,
  content: string,
) {
  let element = document.head.querySelector<HTMLMetaElement>(selector)

  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }

  element.content = content
}

function removeMeta(selector: string) {
  document.head.querySelector(selector)?.remove()
}

function setCanonical(url: string) {
  let canonical =
    document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')

  if (!canonical) {
    canonical = document.createElement('link')
    canonical.rel = 'canonical'
    document.head.appendChild(canonical)
  }

  canonical.href = url
}

function clearJsonLd() {
  document.head.querySelector(`#${JSON_LD_ID}`)?.remove()
}

function setJsonLd(value: Record<string, unknown>) {
  let script = document.head.querySelector<HTMLScriptElement>(
    `#${JSON_LD_ID}`,
  )

  if (!script) {
    script = document.createElement('script')
    script.id = JSON_LD_ID
    script.type = 'application/ld+json'
    document.head.appendChild(script)
  }

  script.textContent = JSON.stringify(value)
}

function setRobots(content: string) {
  setMeta('meta[name="robots"]', 'name', 'robots', content)
}

function baseMeta(
  title: string,
  description: string,
  canonicalUrl: string,
  imageUrl: string,
  type: 'website' | 'product',
) {
  document.title = title
  setCanonical(canonicalUrl)
  setRobots('index,follow,max-image-preview:large')

  setMeta(
    'meta[name="description"]',
    'name',
    'description',
    description,
  )

  setMeta('meta[property="og:type"]', 'property', 'og:type', type)
  setMeta('meta[property="og:site_name"]', 'property', 'og:site_name', 'FerreMichac')
  setMeta('meta[property="og:locale"]', 'property', 'og:locale', 'es_MX')
  setMeta('meta[property="og:title"]', 'property', 'og:title', title)
  setMeta(
    'meta[property="og:description"]',
    'property',
    'og:description',
    description,
  )
  setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl)
  setMeta('meta[property="og:image"]', 'property', 'og:image', imageUrl)

  setMeta(
    'meta[name="twitter:card"]',
    'name',
    'twitter:card',
    'summary_large_image',
  )
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title)
  setMeta(
    'meta[name="twitter:description"]',
    'name',
    'twitter:description',
    description,
  )
  setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', imageUrl)
}

export function applyHomeSeo() {
  baseMeta(
    DEFAULT_TITLE,
    DEFAULT_DESCRIPTION,
    `${SITE_URL}/`,
    DEFAULT_IMAGE,
    'website',
  )

  removeMeta('meta[property="product:price:amount"]')
  removeMeta('meta[property="product:price:currency"]')

  setJsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: 'FerreMichac',
        url: `${SITE_URL}/`,
        logo: DEFAULT_IMAGE,
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: 'FerreMichac',
        publisher: {
          '@id': `${SITE_URL}/#organization`,
        },
        inLanguage: 'es-MX',
      },
    ],
  })
}

export function applyProductSeo(product: ProductDetail) {
  const canonicalUrl = `${SITE_URL}/producto/${encodeURIComponent(product.slug)}`
  const plainDescription = htmlToText(product.description)
  const title =
    product.seoTitle?.trim() ||
    `${product.name}${product.brand ? ` | ${product.brand}` : ''} | FerreMichac`
  const description = truncate(
    product.seoDescription?.trim() ||
      plainDescription ||
      `Consulta precio, variantes y disponibilidad de ${product.name} en FerreMichac.`,
  )
  const imageUrl = product.images[0]?.url
    ? absoluteUrl(product.images[0].url)
    : DEFAULT_IMAGE

  baseMeta(title, description, canonicalUrl, imageUrl, 'product')

  const pricedVariants = product.variants
    .map((variant) => ({
      ...variant,
      salePrice: variant.promotionalPrice ?? variant.price,
    }))
    .filter(
      (variant) =>
        typeof variant.salePrice === 'number' &&
        Number.isFinite(variant.salePrice) &&
        variant.salePrice > 0,
    )

  if (pricedVariants.length > 0) {
    const prices = pricedVariants.map((variant) => variant.salePrice as number)
    const lowPrice = Math.min(...prices)
    const highPrice = Math.max(...prices)
    const currency = pricedVariants[0]?.currency || 'MXN'

    setMeta(
      'meta[property="product:price:amount"]',
      'property',
      'product:price:amount',
      lowPrice.toFixed(2),
    )
    setMeta(
      'meta[property="product:price:currency"]',
      'property',
      'product:price:currency',
      currency,
    )

    setJsonLd({
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': `${canonicalUrl}#product`,
      name: product.name,
      url: canonicalUrl,
      description,
      image:
        product.images.length > 0
          ? product.images.map((image) => absoluteUrl(image.url))
          : [DEFAULT_IMAGE],
      ...(product.brand
        ? {
            brand: {
              '@type': 'Brand',
              name: product.brand,
            },
          }
        : {}),
      ...(product.variants.length === 1 && product.variants[0]?.sku
        ? { sku: product.variants[0].sku }
        : {}),
      offers: {
        '@type': 'AggregateOffer',
        url: canonicalUrl,
        priceCurrency: currency,
        lowPrice: lowPrice.toFixed(2),
        highPrice: highPrice.toFixed(2),
        offerCount: pricedVariants.length,
      },
    })
  } else {
    removeMeta('meta[property="product:price:amount"]')
    removeMeta('meta[property="product:price:currency"]')

    setJsonLd({
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': `${canonicalUrl}#product`,
      name: product.name,
      url: canonicalUrl,
      description,
      image:
        product.images.length > 0
          ? product.images.map((image) => absoluteUrl(image.url))
          : [DEFAULT_IMAGE],
      ...(product.brand
        ? {
            brand: {
              '@type': 'Brand',
              name: product.brand,
            },
          }
        : {}),
    })
  }
}

export function applyUnavailableProductSeo() {
  document.title = 'Producto no disponible | FerreMichac'
  setCanonical(`${SITE_URL}${window.location.pathname}`)
  setRobots('noindex,follow')
  removeMeta('meta[property="product:price:amount"]')
  removeMeta('meta[property="product:price:currency"]')
  clearJsonLd()
}

export function applyAdminSeo() {
  document.title = 'Administración | FerreMichac'
  setRobots('noindex,nofollow')
  clearJsonLd()
}
