# FerreMichac · Catálogo estático independiente (fase 1)

Rama de trabajo: feature/catalogo-estatico. No modificar main, TakunPOS, TakunGO,
la base de datos de producción, Tiendanube ni DNS durante la validación.

## 1. Recuperar catálogo existente en LAB01

El script consulta únicamente productos publicados, variantes activas, categorías
activas, campos comerciales y fotografías activas existentes en el bucket público
ferremichac-products. Utiliza una transacción PostgreSQL de solo lectura y el
gateway local de Storage. No exporta clientes, pedidos, costos, inventario exacto,
roles, usuarios, credenciales ni dumps. Si una fotografía no puede recuperarse,
se detiene sin reemplazar el catálogo vigente. No se descargan imágenes externas.

Desde la copia del repositorio en LAB01:

    cd ~/TakunCode-LAB/projects/ferremichac-web
    git fetch origin
    git worktree add -b feature/catalogo-estatico ../ferremichac-catalogo origin/feature/catalogo-estatico
    cd ../ferremichac-catalogo
    docker ps --format 'table {{.Names}}\t{{.Status}}'
    curl -i --max-time 10 http://127.0.0.1:54321/storage/v1/status
    cd frontend
    npm run catalog:export
    npm ci
    npm run build
    npm run dev -- --host 127.0.0.1

Node 22.16+ (preferiblemente la versión 22 LTS actual) o 24. El comando de exportación
requiere Docker con supabase-db activo y el gateway local. Si el puerto de Storage
no responde, no improvisar una publicación pública: recuperar el LAB o su respaldo
primero. No se necesita service-role key.

Inspeccionar http://127.0.0.1:5173 desde el mismo equipo. Confirmar precios,
descripciones, imágenes, contacto de WhatsApp y cotización con varios productos.
No hay stock en tiempo real ni creación de pedidos o pagos.

## 2. Publicar solo después de la revisión

Los archivos exportados se escriben en frontend/public/catalog/ (catalog.json e
imágenes locales nombradas mediante SHA-256). Revisar el contenido comercial antes
de subirlo. No subir archivos .env, respaldos o dumps. No volver a exportar tras
editar manualmente el snapshot sin guardar esos cambios; el exportador reemplaza
la copia comercial. La compilación falla deliberadamente si no hay catálogo
publicable. El build regenera sitemap.xml.

    git status --short
    git add frontend/public/catalog frontend/public/sitemap.xml
    git diff --cached --stat
    git commit -m "Publicar catálogo comercial y fotografías de FerreMichac"
    git push origin feature/catalogo-estatico

Cloudflare Pages: conectar el repositorio privado y conceder acceso solo a
ferremichac-web. Proyecto de prueba, rama de producción temporal
feature/catalogo-estatico, raíz frontend, comando npm run build, salida dist,
NODE_VERSION=22 (versión actual). No configurar variables de Supabase. Usar URL
pages.dev del proyecto y no conectar DNS de ferremichac.com todavía. Número oficial de WhatsApp confirmado: +52 797 145 3184 (configuración única en frontend/src/lib/quote.ts).

La web conserva el diseño y sus rutas de producto, con búsqueda y filtrado local,
lista en el navegador, envío/copia del texto para WhatsApp. Las disponibilidades
se confirman manualmente; no se descuentan existencias. El código del checkout
y administración anterior permanece en el repositorio sin enlazarse en la app.

## 3. Actualizaciones

Banners: frontend/src/config/banner.ts (enabled, title, description, image). Si
se usa una foto, guardarla en frontend/public/banners/ y utilizar una ruta local.
/catalog/catalog.json es el snapshot público y puede editarse con cuidado, con
validación previa al build. Se recomienda completar a continuación el editor
local de productos/CSV para evitar editar JSON a mano.

El LAB puede permanecer apagado una vez publicado. Backblaze conserva función de
respaldo, no participa en las visitas. No conectar dominio, cancelar Tiendanube
ni fusionar main hasta verificar la copia real y aprobar el resultado.

## Pruebas

    node --experimental-strip-types scripts/test-static-catalog.mjs

La prueba usa datos ficticios en memoria, no publica ni modifica la BD.
