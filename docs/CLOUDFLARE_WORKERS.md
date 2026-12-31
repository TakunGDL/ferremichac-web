# Cloudflare Workers — catálogo estático

Usar el Worker existente ferremichac-web, sin dominio personalizado hasta aprobar la revisión. No contiene código Worker ni utiliza Supabase. La rama main queda intacta.

En Settings > Build, configurar:
- Production branch: feature/catalogo-estatico
- Root directory: /
- Build command: npm --prefix frontend ci && npm --prefix frontend run build
- Deploy command: npx --yes wrangler@4.177.0 deploy --config wrangler.jsonc
- Desactivar preview builds de las demás ramas para evitar compilar el desarrollo anterior.

El directorio frontend/dist se genera en el build. No ejecutar Wrangler sin la configuración de esta rama. Revisar la URL workers.dev y /catalog/catalog.json, rutas de producto y WhatsApp. No conectar el dominio todavía. Los precios son históricos, fotos pendientes; noindex sigue habilitado.

## Validación de primera publicación (31/12/2026)

La captura del panel muestra la rama correcta, pero los comandos aparecen truncados; confirmar que coinciden íntegramente con los anteriores. Guardar la configuración antes de compilar. Un nuevo commit en esta rama activa Workers Builds si están habilitadas las compilaciones. En Implementaciones comprobar que la rama de la nueva compilación sea feature/catalogo-estatico, no main. El build debe generar y validar los 1,171 productos históricos, y Wrangler debe publicar únicamente frontend/dist. Comprobar las rutas desde la URL workers.dev, no desde el dominio comercial. No reintentar la compilación anterior de main.
