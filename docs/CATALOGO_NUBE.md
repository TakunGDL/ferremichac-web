# FerreMichac · catálogo en la nube (versión de revisión)

Rama feature/catalogo-estatico. El sitio funciona sin Supabase, LAB01, DigitalOcean
ni Stripe. No conectar el dominio ni cancelar Tiendanube todavía.

## Datos recuperados

Se importó el CSV de Tiendanube del 24/09/2026: 1,171 productos visibles,
1,774 variantes, 12 categorías; 6 productos ocultos excluidos. No se incluyeron
costos, inventario, cuentas, clientes, archivos .env ni datos financieros.
Descripciones convertidas a texto plano (máximo 2,000 caracteres). Precios
históricos orientativos, sin garantía de vigencia; precio cero se trata como
por confirmar. La copia no refleja necesariamente las correcciones posteriores
en LAB01; no se deduplicó por SKU. Las fotos no estaban incluidas en el CSV.
Pendiente recuperar la copia depurada y las imágenes del respaldo anterior.

## Edición web

En GitHub selecciona feature/catalogo-estatico y abre catalog-content/products/.
Los archivos numerados contienen los productos ordenados alfabéticamente. Se
puede usar github.dev (tecla punto) para buscar el nombre o SKU en todos los
archivos y editar el JSON, sin instalar nada. Editar solo los campos comerciales.
No modificar los identificadores al editar un producto. Las categorías están en
catalog-content/categories.json. Los banners se configuran en
frontend/src/config/banner.ts; las imágenes de banner van en frontend/public/banners.
El editor visual de catálogo se desarrollará después de la revisión.

El comando npm run build en frontend genera catalog.json desde catalog-content,
valida los datos y genera el sitemap. El JSON generado no es fuente de edición.
El exportador LAB anterior sigue en el repositorio, pero la versión nube usa
catalog-content; para migrar una copia LAB se debe transformar sus datos y fotos
a esta fuente, no volver a ejecutar el exportador sobre la versión nube.

## Cloudflare Pages

1. En el dashboard: Workers & Pages > Create application > Pages / Import
   existing Git repository. Autoriza únicamente TakunGDL/ferremichac-web.
2. Nombre de prueba: ferremichac-catalogo (si está disponible).
3. Rama: feature/catalogo-estatico. Framework Vite/React, raíz frontend,
   build npm run build, salida dist. NODE_VERSION=22 (LTS actualizado).
4. Guardar y desplegar. Compartir URL pages.dev para revisar.
5. No configurar claves Supabase. No conectar dominio hasta verificar fotografías,
   precios, número WhatsApp, filtros, móviles y datos comerciales. El header
   X-Robots-Tag noindex, nofollow evita indexación durante la revisión; no es
   autenticación ni impide acceso a quien conozca la URL. Quitar al lanzar.

Ya existe un proyecto Supabase con nombre FerreMichac que contiene información
administrativa: no usarlo ni exponerlo. No se necesita otro proyecto.
Backblaze es respaldo opcional; recuperar storage.tar.gz y el mapa de imágenes
del respaldo (o database.dump procesado en un entorno privado). No subir dumps
a GitHub ni compartir claves. El número WhatsApp en el código se debe confirmar.
