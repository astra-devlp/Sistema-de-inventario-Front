# Pendientes del back

Cosas que el front necesita o que no cuadran con el contrato. El back es solo referencia desde este repositorio:
aquí se anotan, no se arreglan. Ordenados por prioridad (1 = más urgente).

## Prioridad alta

### 1. Endpoint para cambiar la propia contraseña — HECHO

`POST /users/me/password` acepta a cualquier autenticado (también con plan vencido) con contraseña actual y nueva.
El front lo usa en «Mi cuenta».

### 2. Un Cajero puede registrar entradas de stock — HECHO

`POST /stock/entries` exige Administrador o Supervisor. El front solo muestra «Entrada» a esos roles.

### 3. El stock no se restringe por sede asignada — HECHO

`GET /stock` filtra por sedes asignadas (Administrador: todas).

## Prioridad media

### 4. El turno debería traer el nombre del cajero — HECHO

`ShiftResponseSchema` incluye `user_name` y `closed_by_name`.

### 5. El seed de demo debería crear un administrador de plataforma — HECHO

`seed_demo_caja` crea `plataforma@demo.co` / `Demo-Plataforma-12`.

## Prioridad baja

### 6. Clientes no se pueden desactivar — HECHO

`customers.is_active` (migración `0019`); `PATCH` acepta `is_active`.

## No verificado

Funciona según el contrato y las pruebas unitarias, pero **no se ha comprobado de punta a punta** (por falta de
hardware o de datos de prueba). Verificar antes de dar por buenos:

- **Impresión en térmica real.** El comprobante de venta y el DEV de devolución se diseñaron para 80 mm y se vieron en
  pantalla y en la vista de impresión del navegador, pero no en una impresora térmica física.
- **Lector de códigos físico.** La búsqueda y el escaneo se probaron tecleando el código; falta probar con un lector
  real (velocidad de las teclas, sufijo Enter, distintas simbologías).
- **El 409 de anular con turno cerrado.** El front muestra el detalle del 409 tal cual, pero no se provocó esa respuesta
  contra el back (anular una venta cuyo turno ya está cerrado).
- **Cierre forzado del Administrador sobre otra sede.** El cierre de un turno ajeno por el Administrador no se probó
  contra una sede distinta de la suya.
- **Paginación de más de 100 turnos.** Los listados de turnos piden páginas, pero la demo nunca tuvo más de 100; no se
  comprobó el paso a la segunda página ni el límite.
