# Administración privada de FerreMichac (primera versión)

Se publica en `/admin` sobre el Worker existente. La API no acepta credenciales
ni tokens desde el navegador. Bloquea por defecto hasta que estén configurados
el emisor, la audiencia y los correos autorizados de Cloudflare Access. El
catálogo público sigue siendo estático y no depende de GitHub durante las visitas.

## Activación (propietario)

1. GitHub > Settings > Developer settings > Personal access tokens > Fine-grained
   tokens > Generate new token. Resource owner: TakunGDL; solo repositorio
   `ferremichac-web`; Repository permissions: Contents Read and write (Metadata
   Read implícito). Expiración corta razonable y renovación antes de vencer.
   No otorgar acceso a todos los repositorios, administración, Workflows ni otros
   permisos. No pegar el token en chat, código, variables VITE_ ni logs.
2. Cloudflare Zero Trust > Access controls > Applications. Identificar la
   aplicación que protege `ferremichac-web.takuncode.workers.dev`. En Additional
   settings copiar su Application Audience (AUD) Tag. Confirmar el dominio de
   equipo `https://<team>.cloudflareaccess.com` y la política Allow únicamente
   para los correos administradores autorizados (sin Everyone, Bypass o Service
   Auth). El emisor no se toma de la solicitud. Mantener la protección existente.
3. Cloudflare Workers & Pages > ferremichac-web > Settings > Variables and Secrets
   (entorno de ejecución, NO variables de compilación):
   - `ACCESS_ISSUER` (Text): dominio de equipo HTTPS sin barra al final.
   - `ACCESS_AUD` (Text): Audience de esa aplicación.
   - `ADMIN_EMAILS` (Text): correos autorizados separados por comas.
   - `GITHUB_TOKEN` (Secret, cifrado): token granular del paso 1.
   Guardar/desplegar. `keep_vars: true` conserva variables del dashboard al
   publicar desde GitHub. Nunca poner credenciales en wrangler.jsonc.
4. Abrir `https://ferremichac-web.takuncode.workers.dev/admin`, iniciar sesión.
   Confirmar que el catálogo lee datos y que una ventana incógnita sin sesión no
   puede leer `/admin/api/parts`. Probar primero un banner desactivado o editar
   un solo campo de prueba; esperar compilación en Cloudflare.
5. Antes de conectar `ferremichac.com`, configurar Access para `/admin` y
   `/admin/*` en el dominio definitivo, conservar el control JWT/allowlist,
   actualizar `ACCESS_AUD` y comprobar que la API sigue rechazada sin sesión.
   No quitar la protección actual ni modificar DNS aún.

## Alcance

- Búsqueda, filtros publicados/ocultos/sin foto, alta, edición de nombre, marca,
  descripción, categorías, variantes, SKU, precio normal/promocional.
- Foto principal (JPG/PNG/WEBP, compresión en navegador, límite 900 KB tras
  compresión), quitar/reemplazar portada, mostrar/ocultar producto sin borrarlo.
- Banner de temporada: activar/desactivar, texto y foto.
- Cada guardado genera un commit atómico en `feature/catalogo-estatico` con el
  estado de origen verificado; rama main intacta. Si se produce un conflicto,
  recargar antes de reintentar. La web pública cambia después del build exitoso.
- Ocultar no elimina las fotografías del repositorio; no usar este mecanismo
  para información confidencial. Los productos ocultos no aparecen en el JSON
  ni sitemap regenerados después de la compilación.
- La administración no gestiona pedidos, clientes, stock real o pagos; estas
  operaciones se mantienen fuera del sitio. Estadísticas y horarios editables:
  siguiente etapa. No se requiere Supabase ni otro servidor.

## Pruebas locales

    node scripts/test-admin-worker.mjs
    node --experimental-strip-types scripts/test-static-catalog.mjs
    npm --prefix frontend run build

Las pruebas de autenticación y escritura usan claves y GitHub simulados; ninguna
modifica producción. Verificación final de Cloudflare Access y guardado real
pendiente hasta configurar los secretos del propietario.
