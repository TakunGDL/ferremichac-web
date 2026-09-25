# FerreMichac · Checklist de salida a producción

## Arquitectura inicial

La primera producción debe ejecutarse fuera de LAB01.

Ruta pública:

```text
Internet
  -> DNS
  -> Caddy :80/:443
  -> ferremichac-web :8080
  -> Supabase gateway privado
     -> Auth
     -> PostgREST
     -> Storage
     -> PostgreSQL
```

El dominio público de la tienda es `https://www.ferremichac.com`.
El dominio raíz `https://ferremichac.com` redirige a `www`.

## DNS

Antes de levantar Caddy:

- crear registro A para `ferremichac.com` hacia la IP pública del servidor;
- crear registro A para `www.ferremichac.com` hacia la misma IP;
- abrir TCP 80 y TCP/UDP 443;
- confirmar que ningún otro servicio ocupa esos puertos.

Caddy obtiene y renueva TLS automáticamente.

## Supabase

El backend productivo no debe ser LAB01.

En la instalación productiva:

- PostgreSQL y Storage deben usar almacenamiento persistente;
- el gateway de Supabase debe ser accesible por la red privada de Docker;
- `SUPABASE_PUBLIC_URL`, `API_EXTERNAL_URL` y `SITE_URL` deben usar HTTPS;
- nunca exponer `SERVICE_ROLE_KEY` al frontend;
- usar una clave publishable/anon para el build público;
- respaldar PostgreSQL y objetos de Storage por separado.

## Storage

Las imágenes de FerreMichac ya usan rutas propias bajo:

```text
/api/storage/v1/object/public/ferremichac-products/...
```

Antes de retirar Tiendanube, el bucket productivo debe contener todos los
objetos y la auditoría de `product_images` debe reportar cero pendientes.

Para producción se recomienda un backend durable de Storage, idealmente
S3-compatible o un volumen persistente con respaldo externo.

## Backups

Mínimo operativo inicial:

- base de datos: respaldo diario;
- Storage: respaldo diario o replicación del backend de objetos;
- copia fuera del servidor de producción;
- retención mínima sugerida: 7 diarios + 4 semanales + 3 mensuales;
- prueba de restauración antes del lanzamiento y después de cambios mayores.

Un backup que nunca se ha restaurado no cuenta como recuperación verificada.

## Deploy

El despliegue debe usar:

```bash
docker compose \
  --env-file /ruta/privada/ferremichac-production.env \
  -f docker-compose.production.example.yml \
  -f docker-compose.edge.example.yml \
  up -d --build
```

Después de cada despliegue ejecutar:

```bash
FERREMICHAC_SMOKE_URL=https://www.ferremichac.com \
FERREMICHAC_SMOKE_API_KEY=<publishable-o-anon> \
node scripts/production-smoke-test.mjs
```

## Criterio de lanzamiento

No retirar Tiendanube hasta que se hayan verificado conjuntamente:

- navegación y URLs de producto;
- catálogo, búsqueda y categorías;
- imágenes propias;
- carrito y checkout;
- administración;
- HTTPS y redirecciones DNS;
- sitemap público;
- backup de PostgreSQL;
- backup de Storage;
- restauración de prueba;
- smoke test productivo sin fallos.
