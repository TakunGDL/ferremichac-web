# FerreMichac · Arquitectura de producción y continuidad

## Objetivo

FerreMichac debe poder operar aunque el equipo de laboratorio esté apagado,
reiniciándose, sin Internet o en mantenimiento.

La arquitectura recomendada es:

```text
                         ┌─────────────────────┐
Internet / clientes --->│ www.ferremichac.com │
                         └──────────┬──────────┘
                                    │
                                    v
                         ┌─────────────────────┐
                         │ Producción en nube  │
                         │ VPS / servidor      │
                         │ Caddy + Web + API   │
                         │ Supabase + Postgres │
                         └──────────┬──────────┘
                                    │
                         backups diarios
                                    │
                                    v
                         ┌─────────────────────┐
                         │ Backblaze B2        │
                         │ copia externa       │
                         └─────────────────────┘

TakunCode LAB / ThinkCentre
  ├─ desarrollo
  ├─ staging
  ├─ pruebas
  ├─ restauraciones
  ├─ demos
  └─ posible standby manual de emergencia
```

## Principio operativo

El dominio público apunta a producción en nube.

El equipo físico no necesita estar encendido para que la tienda pública siga
funcionando si la nube es el origen principal.

El laboratorio físico puede contener una copia reciente para recuperación,
pruebas o contingencia, pero no debe convertirse automáticamente en producción
sin una estrategia de DNS/failover y sincronización de datos.

## Alternativas

### Nube como producción principal

Recomendada para FerreMichac.

Ventajas:

- no depende de la electricidad del local/casa;
- no depende del ISP doméstico;
- IP pública estable;
- TLS y DNS más sencillos;
- mejor acceso remoto;
- más sencillo crecer recursos.

### Equipo físico como producción principal

Es técnicamente posible, pero requiere además:

- energía permanente y UPS;
- Internet estable;
- IP pública o túnel/reverse proxy;
- resolver CGNAT si existe;
- firewall y actualizaciones;
- monitoreo;
- discos confiables;
- backups fuera del equipo;
- plan para cortes eléctricos y fallas del ISP.

No se recomienda como único punto público de FerreMichac.

### Híbrido

La opción objetivo:

- nube = producción;
- físico = laboratorio + staging + recuperación;
- B2 = backup externo.

Más adelante puede añadirse un standby sincronizado y failover automatizado si
el volumen de negocio lo justifica.

## TakunCode LAB en Lenovo ThinkCentre M700

Un M700 con i5, 32 GB RAM y al menos 500 GB puede ser una buena base para:

- Docker;
- Supabase de laboratorio;
- PostgreSQL;
- aplicaciones React/Vite;
- staging;
- builds;
- pruebas;
- restauraciones;
- servicios internos de TakunCode.

Para base de datos y contenedores se recomienda SSD, no depender únicamente de
un disco mecánico. La capacidad de 32 GB RAM es amplia para el laboratorio
actual.

No debe considerarse alta disponibilidad por sí solo. Sigue siendo una sola
máquina, una sola fuente de energía y una sola conexión.

## Roadmap funcional restante

### 7.16 Producción real

- VPS;
- SSH;
- firewall;
- Docker;
- despliegue privado;
- HTTPS;
- dominio;
- backups;
- smoke tests.

### 7.17 Administración de catálogo

- alta/edición de productos;
- precio y promociones;
- categorías;
- variantes;
- imágenes;
- inventario;
- publicación/despublicación.

### 7.18 Ventas y operación

- tablero de pedidos;
- ventas por periodo;
- ticket promedio;
- productos vendidos;
- estados de pago;
- pedidos pendientes;
- inventario relacionado con pedidos.

### 7.19 Analítica de visitas y conversión

- visitas;
- sesiones;
- páginas/productos vistos;
- búsquedas;
- agregar al carrito;
- inicio de checkout;
- compra;
- conversión;
- fuentes/campañas cuando apliquen.

### 7.20 Lanzamiento y operación

- pruebas finales;
- generación completa de sitemap;
- DNS;
- monitoreo;
- alertas;
- validación post-cambio;
- periodo de convivencia con Tiendanube;
- retiro de Tiendanube cuando la nueva tienda esté estable.

## Hitos para uso

Administración de productos usable:
7.17.

Ventas administrables:
la base ya contiene pedidos y flujo admin; 7.18 completa el tablero y métricas.

Analítica de visitas:
7.19.

Tienda pública independiente de Tiendanube:
7.20, después de producción, DNS y validaciones.
