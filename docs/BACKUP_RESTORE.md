# FerreMichac · Backup y recuperación

## Objetivo

Un respaldo completo de FerreMichac tiene dos componentes independientes:

1. PostgreSQL, que contiene catálogo, inventario, pedidos, Auth y metadatos de Storage.
2. Los objetos físicos de Supabase Storage.

Los metadatos de Storage y los archivos físicos deben conservarse juntos para
una recuperación completa.

## Crear un backup

Desde el repositorio:

```bash
./scripts/backup-selfhosted.sh
```

Por defecto usa:

- contenedor DB: `supabase-db`;
- base: `postgres`;
- proyecto Supabase: `$HOME/TakunCode-LAB/supabase/supabase-project`;
- Storage: `volumes/storage`;
- destino: `$HOME/ferremichac-backups`.

Todos pueden sobrescribirse con variables de entorno.

El backup crea:

```text
TIMESTAMP/
  database.dump
  storage.tar.gz
  manifest.txt
  SHA256SUMS
  config/
```

El script usa `umask 077`: los archivos resultantes son privados para el
usuario que ejecuta el backup.

## Verificar integridad

```bash
./scripts/verify-backup.sh
```

La verificación comprueba SHA-256, que el dump sea legible por `pg_restore`
y que el archivo de Storage pueda recorrerse.

## Restauración de prueba

```bash
./scripts/test-restore.sh
```

Crea una base temporal en el mismo PostgreSQL, restaura el dump y compara
conteos críticos contra la base activa. Al terminar elimina la base temporal.

Esta prueba no modifica la base `postgres` activa.

## Secretos

Los backups no copian `.env` y excluyen deliberadamente el esquema interno
`vault`. Esto evita incluir secretos almacenados por Supabase Vault y evita
errores de permisos durante una restauración aislada.

Conservar fuera del servidor, idealmente en un gestor de secretos:

- `POSTGRES_PASSWORD`;
- `JWT_SECRET`;
- claves publishable/anon;
- claves secret/service_role;
- credenciales SMTP;
- credenciales S3 cuando apliquen;
- configuración DNS y credenciales del proveedor.

## Producción

El backup local del mismo servidor no protege contra pérdida total de disco.

Antes del lanzamiento público se requiere además una copia fuera del host.
Para Storage en S3-compatible, usar versionado/replicación o una herramienta
como rclone hacia otro destino.

La política inicial recomendada para FerreMichac es:

- 7 copias diarias;
- 4 copias semanales;
- 3 copias mensuales;
- al menos una copia fuera del servidor;
- una restauración de prueba periódica.

## Nota sobre Supabase

La restauración completa debe hacerse sobre una instalación Supabase compatible
con la versión del backup. Los archivos de Storage se recuperan por separado de
PostgreSQL; el dump conserva sus metadatos, pero no sustituye el archivo
`storage.tar.gz`.

## Automatización

El repositorio incluye `scripts/backup-maintenance.sh`, que ejecuta en orden:

1. backup de PostgreSQL + Storage;
2. verificación SHA-256 y estructura;
3. copia externa si `FERREMICHAC_OFFSITE_REMOTE` está configurado;
4. rotación local 7 diarios / 4 semanales / 3 mensuales.

La rotación nunca elimina el backup más reciente.

### Probar la rotación sin borrar

```bash
python3 scripts/prune-backups.py --dry-run
```

### Copia externa

La copia externa usa `rclone`. Las credenciales pertenecen a la configuración
privada de rclone del sistema y no al repositorio.

Después de configurar un remote de rclone:

```bash
export FERREMICHAC_OFFSITE_REMOTE='mi-remote:FerreMichac'
bash scripts/sync-backup-offsite.sh
```

El script compara hashes SHA-256 entre la copia local y la remota.

### systemd de usuario

Las unidades de ejemplo están en `deploy/systemd/`.

Instalación:

```bash
mkdir -p ~/.config/systemd/user ~/.config/ferremichac

cp deploy/systemd/ferremichac-backup.service ~/.config/systemd/user/
cp deploy/systemd/ferremichac-backup.timer ~/.config/systemd/user/
cp deploy/systemd/ferremichac-restore-test.service ~/.config/systemd/user/
cp deploy/systemd/ferremichac-restore-test.timer ~/.config/systemd/user/

cp deploy/systemd/backup.env.example ~/.config/ferremichac/backup.env
```

Editar `~/.config/ferremichac/backup.env` si se requiere un destino externo.

Activar:

```bash
systemctl --user daemon-reload
systemctl --user enable --now ferremichac-backup.timer
systemctl --user enable --now ferremichac-restore-test.timer
```

Consultar:

```bash
systemctl --user list-timers 'ferremichac-*'
journalctl --user -u ferremichac-backup.service
journalctl --user -u ferremichac-restore-test.service
```

El timer diario corre aproximadamente a las 03:15 y la restauración de prueba
los domingos aproximadamente a las 04:30. `Persistent=true` permite recuperar
una ejecución perdida cuando el equipo estuvo apagado.

En el servidor productivo, ajustar las rutas de los servicios si el repositorio
no vive bajo `~/TakunCode-LAB/projects/ferremichac-web`.
