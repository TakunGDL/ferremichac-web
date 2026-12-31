# Cloudflare Workers — catálogo estático

Usar el Worker existente ferremichac-web, sin dominio personalizado hasta aprobar la revisión. No contiene código Worker ni utiliza Supabase. La rama main queda intacta.

En Settings > Build, configurar:
- Production branch: feature/catalogo-estatico
- Root directory: /
- Build command: npm --prefix frontend ci && npm --prefix frontend run build
- Deploy command: npx --yes wrangler@4.177.0 deploy --config wrangler.jsonc
- Desactivar preview builds de las demás ramas para evitar compilar el desarrollo anterior.

El directorio frontend/dist se genera en el build. No ejecutar Wrangler sin la configuración de esta rama. Revisar la URL workers.dev y /catalog/catalog.json, rutas de producto y WhatsApp. No conectar el dominio todavía. Los precios son históricos, fotos pendientes; noindex sigue habilitado.
