#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const API_URL =
  process.env.FERREMICHAC_LOCAL_API_URL ??
  'http://127.0.0.1:54321/rest/v1'
const API_KEY = process.env.FERREMICHAC_API_KEY
const SITE_URL = (
  process.env.FERREMICHAC_PUBLIC_SITE_URL ??
  'https://ferremichac.com'
).replace(/\/$/, '').replace(/^https?:\/\/www\.ferremichac\.com(?=\/|$)/i, 'https://ferremichac.com')

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const outputPath = path.resolve(
  scriptDir,
  '../frontend/public/sitemap.xml',
)

if (!API_KEY) {
  console.error('Falta FERREMICHAC_API_KEY.')
  process.exit(1)
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

async function fetchPublishedProducts() {
  const products = []
  const pageSize = 500

  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(
      `${API_URL}/products?select=slug&published=eq.true&order=slug.asc&limit=${pageSize}&offset=${offset}`,
      {
        headers: {
          apikey: API_KEY,
          Authorization: `Bearer ${API_KEY}`,
          'Accept-Profile': 'ferremichac',
        },
      },
    )

    if (!response.ok) {
      throw new Error(
        `No se pudo consultar productos (HTTP ${response.status}): ${await response.text()}`,
      )
    }

    const rows = await response.json()
    products.push(...rows)

    if (rows.length < pageSize) {
      break
    }
  }

  return products
}

const products = await fetchPublishedProducts()

const urls = [
  `${SITE_URL}/`,
  ...products.map(
    (product) =>
      `${SITE_URL}/producto/${encodeURIComponent(product.slug)}`,
  ),
]

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map(
    (url) =>
      `  <url><loc>${escapeXml(url)}</loc></url>`,
  ),
  '</urlset>',
  '',
].join('\n')

await fs.mkdir(path.dirname(outputPath), { recursive: true })
await fs.writeFile(outputPath, xml, 'utf8')

console.log(`Productos publicados: ${products.length}`)
console.log(`URLs en sitemap: ${urls.length}`)
console.log(`Generado: ${outputPath}`)
