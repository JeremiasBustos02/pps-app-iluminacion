# API — Sistema de Gestión de Alumbrado Público

Referencia de los endpoints REST expuestos actualmente por el backend (Spring Boot). Documenta lo
que existe hoy en el código; las columnas **RF** y **Notas** señalan brechas respecto a la especificación
de requisitos.

## Convenciones generales

- **Base URL:** `/api`
- **Formato:** JSON (`Content-Type: application/json`)
- **Autenticación:** ⚠️ **No implementada todavía.** Todos los endpoints son públicos
  (`SecurityConfig` usa `permitAll()`). Cuando se implemente JWT (ver `arquitectura.md`), se espera:
  `Authorization: Bearer <token>` en cada request salvo `POST /api/auth/login` y `POST /api/usuarios`
  (auto-registro de vecino).
- **Soft delete:** los recursos con `deletedAt` (Usuario, Zona, Luminaria, Cuadrilla, Material) no se
  borran físicamente; el `DELETE` marca `deletedAt` y los `GET` los excluyen automáticamente.
- **Códigos de estado usados:** `200 OK`, `201 Created`, `204 No Content`, `404 Not Found`.
  `GlobalExceptionHandler` traduce los errores a un JSON con el motivo en `message`: reglas de negocio,
  datos que rechaza la base o pedidos que no se pueden leer → `400`; falla de la base → `500`. El detalle
  técnico (SQL, JSON) nunca va en la respuesta.

---

## Permisos por rol (resumen)

Todo endpoint salvo los públicos (`/api/auth/registro`, `/api/auth/login`, `/api/auth/recuperar`, `/api/auth/restablecer`, `GET /api/luminarias/mapa`) exige `Authorization: Bearer <token>`: sin token responde `401`, con un rol no permitido `403`. La matriz está verificada por `AutorizacionPorRolTest`.

| Recurso | VECINO | TECNICO | ADMINISTRADOR |
|---------|:------:|:-------:|:-------------:|
| `GET /api/zonas`, `GET /api/tc` (lectura) | ✅ | ✅ | ✅ |
| `GET /api/luminarias/{id}/reclamos-activos` | ✅ | ✅ | ✅ |
| `POST/PUT/DELETE /api/zonas`, `POST/DELETE /api/tc` | ❌ | ❌ | ✅ |
| `GET/PUT /api/perfil/notificaciones` (siempre sobre el usuario del token) | ✅ | ❌ | ❌ |
| `/api/movimientos-stock/**` (también los `GET`) | ❌ | ❌ | ✅ |
| `GET /api/reclamos`, `GET /api/reclamos/resumen` | ❌ | ❌ | ✅ |
| `PATCH /api/reclamos/{id}/estado` | ❌ | ✅ salvo `RECHAZADO` y `CERRADO` | ✅ |
| `GET /api/reclamos/{id}/paquete` | ❌ | ✅ | ✅ |
| `/api/hojas-de-ruta` (listar, detalle, `con-reclamos`, crear, borrar) y `/api/hoja-ruta-reclamos/**` | ❌ | ❌ | ✅ |
| `GET /api/hojas-de-ruta/mi-hoja-del-dia` y `POST …/mi-hoja-del-dia/reclamos/{id}/atender` | ❌ | ✅ | ❌ |
| `/api/reparacion-materiales/**`, `/api/reparacion-tecnicos/**` | ❌ | ✅ | ✅ |
| `POST /api/reclamos/{id}/fotos` (solo sobre un reclamo propio) | ✅ | ❌ | ✅ |
| `GET /api/reclamos/{id}/fotos` y `…/fotos/{fotoId}` | Solo las propias | ✅ | ✅ |

---

## Usuarios

Base: `/api/usuarios`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/usuarios` | — | `200` `Usuario[]` (sin eliminados) | RF-04. No filtra por rol |
| GET | `/api/usuarios/{id}` | — | `200` `Usuario` / `404` | |
| POST | `/api/usuarios` | `Usuario` (nombre, rol, email, passwordHash, dni, celular, calle, numeroCalle, referenciaDomicilio) | `201` `Usuario` | RF-01. ⚠️ `passwordHash` se persiste tal cual, **sin encriptar con BCrypt** todavía |
| PUT | `/api/usuarios/{id}` | `Usuario` (nombre, celular, calle, numeroCalle, referenciaDomicilio) | `200` `Usuario` | El rol y el email no se actualizan por este endpoint |
| DELETE | `/api/usuarios/{id}` | — | `204` | Soft delete (RF-04) |

El DNI tiene que tener 7 u 8 dígitos y el email un formato válido (`nombre@dominio.algo`, hasta 150 caracteres); si no,
`400` con el motivo en `message` (`ReglaDatosPersonales`). Vale para `POST /api/auth/registro` y `POST /api/usuarios`; en
el `PUT` se revisan solo si cambian, y el login no lo exige: las cuentas anteriores siguen funcionando.

**Pendiente:** `POST /api/auth/login` (RF-03) no existe todavía.

---

## Recuperación de contraseña

Públicos, sin token de sesión.

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| POST | `/api/auth/recuperar` | `{dni}` | `200` `{message}` / `429` | RF-03. La misma respuesta exista o no la cuenta. `429` al superar el límite por IP |
| POST | `/api/auth/restablecer` | `{token, password}` | `204` / `400` / `410` | `400`: la contraseña no cumple la regla y el link sigue sirviendo. `410`: link vencido, usado, reemplazado o inválido, con el motivo en `message`. Cierra las sesiones abiertas |

---

## Perfil del vecino

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/perfil/notificaciones` | — | `200` `{email, celular, avisosEmail, avisosEmailFecha, avisosWhatsapp, avisosWhatsappFecha}` | RF-12. Solo VECINO, sus propios datos |
| PUT | `/api/perfil/notificaciones` | `{celular, avisosEmail, avisosWhatsapp}` | `200` igual que el GET / `400` | El celular se guarda como `+549…`; vacío lo borra. Desmarcar un canal es la baja: cancela lo pendiente |

`POST /api/auth/registro` acepta los mismos tres campos, opcionales. Un celular inválido responde `400`.

---

## Zonas

Base: `/api/zonas`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/zonas` | — | `200` `Zona[]` | |
| GET | `/api/zonas/{id}` | — | `200` `Zona` / `404` | |
| POST | `/api/zonas` | `Zona` (nombre) | `201` `Zona` | |
| PUT | `/api/zonas/{id}` | `Zona` (nombre) | `200` `Zona` | |
| DELETE | `/api/zonas/{id}` | — | `204` | Soft delete |

---

## Luminarias

Base: `/api/luminarias`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/luminarias` | — | `200` `LuminariaResponseDTO[]` | Incluye `latitud`/`longitud` planos y `zonaNombre` |
| GET | `/api/luminarias/{id}` | — | `200` `LuminariaResponseDTO` / `404` | |
| GET | `/api/luminarias/{id}/reclamos-activos` | — | `200` `ReclamoActivoDTO[]` (numeroSeguimiento, estado, tipoReclamoNombre, fecha) | Reclamos abiertos, del más nuevo al más viejo. Sin datos del autor ni observación |
| GET | `/api/luminarias/zona/{zonaId}` | — | `200` `LuminariaResponseDTO[]` | Soporta filtro por zona (RF-06 / mapa) |
| POST | `/api/luminarias` | `LuminariaDTO` (potencia, columna, tipo, estado, zonaId, latitud, longitud) | `201` `LuminariaResponseDTO` / `400` con `message` | RF-06. Solo ADMINISTRADOR; exige coordenadas, `tipo` (`LED`/`Halógeno`) y zona activa |
| PUT | `/api/luminarias/{id}` | `LuminariaDTO` | `200` `Luminaria` | |
| DELETE | `/api/luminarias/{id}` | — | `204` | Soft delete |

**Pendiente:** filtro por `estado` (el repositorio `findByEstadoAndDeletedAtIsNull` existe pero no está
expuesto en el controller); cálculo de color/prioridad para el mapa (RF-05).

---

## Tipos de reclamo

Base: `/api/tc`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/tc` | — | `200` `TipoReclamo[]` (incluye `descripcion` y `orden`) | Ordenado por `orden` (los sin orden al final). Catálogo seedeado (RF-07): Luminaria apagada, Parpadeo intermitente, Caída de rama, Poste dañado o caído, Cableado expuesto, Corte de luz general, Otro |
| GET | `/api/tc/{id}` | — | `200` `TipoReclamo` / `404` | |
| POST | `/api/tc` | `TipoReclamo` (nombre, prioridad, descripcion, orden) | `201` `TipoReclamo` | |
| DELETE | `/api/tc/{id}` | — | `204` | ⚠️ Hard delete (`TipoReclamo` no tiene `deletedAt`) |

---

## Reclamos

Base: `/api/reclamos`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/reclamos` | — (query params) | `200` `Pagina<ReclamoListado>` / `400` | Solo ADMINISTRADOR. Paginado, con filtros y orden. Ver abajo |
| GET | `/api/reclamos/resumen` | — | `200` `{sinAtender, vencidos, esperaEdea}` | Solo ADMINISTRADOR. Cantidades de todos los reclamos |
| GET | `/api/reclamos/{id}/paquete` | — | `200` `ReclamoPaqueteDTO` / `400` | RF-11. TECNICO o ADMINISTRADOR. Incluye `observacionVecino`, `vencido`, `sinAtender` y `hojas` (`{id, fecha, cuadrilla, vigente}`, de la más nueva a la más vieja) |
| GET | `/api/reclamos/{id}` | — | `200` `Reclamo` / `404` | A un VECINO que consulta un reclamo ajeno le llegan `usuarioId` y `usuarioNombre` en `null` |
| GET | `/api/reclamos/seguimiento/{numeroSeguimiento}` | — | `200` `Reclamo` / `404` | RF-08. Mismo ocultamiento del autor que el `GET` por id |
| POST | `/api/reclamos` | `ReclamoRequest` (luminariaId, tipoReclamoId) | `201` `ReclamoResponse` | RF-07/RF-08/RF-09/RF-10. Genera `numeroSeguimiento`, `estado=PENDIENTE` y `tiempoEstimado` automáticamente. ⚠️ `usuarioId` queda `null` hasta que exista JWT |
| PATCH | `/api/reclamos/{id}/estado?estado=...&observacion=...` | — (query params) | `200` `Reclamo` / `400` si la transición no es válida | RF-20. TECNICO o ADMINISTRADOR; pasar a `RECHAZADO` o `CERRADO`, solo ADMINISTRADOR (`403`). Para `RECHAZADO` la observación no puede estar vacía. No sirve para pasar a `RESUELTO` ni para sacar un reclamo de `ESPERA_EDEA` |
| POST | `/api/reclamos/{id}/respuesta-edea` | `{ resuelto: boolean, detalle?: string }` | `200` `Reclamo` / `400` / `404` / `409` si ya no espera a EDEA | RF-17. Ver abajo |

**Listado (`GET /api/reclamos`):** todos los parámetros son opcionales y se combinan.

| Parámetro | Valor |
|-----------|-------|
| `estado` | Uno o varios separados por coma: `PENDIENTE,ASIGNADO` |
| `zonaId`, `tipoReclamoId` | Id |
| `prioridad` | `ALTA` (3 o más), `MEDIA` (2) o `BAJA` (1 o sin prioridad) |
| `desde`, `hasta` | Fecha de carga, `AAAA-MM-DD`. Los dos días entran completos |
| `vencidos=true` | Con el plazo pasado y corriendo: no cuentan los de `ESPERA_EDEA` ni los terminados |
| `sinAtender=true` | Ver abajo |
| `porAsignar=true` | Los que necesitan una hoja de ruta: `PENDIENTE` y los sin atender |
| `texto` | Número de seguimiento, vecino, tipo o número de luminaria. No distingue mayúsculas ni tildes |
| `orden` | `ANTIGUEDAD` (por defecto), `VENCIMIENTO`, `PRIORIDAD` (y a igual prioridad, antigüedad) o `ESPERA_EDEA` (primero los que esperan a EDEA hace más tiempo) |
| `pagina`, `tamano` | Desde 1; 20 por página, máximo 100 |

Responde `{items, pagina, tamano, total, totalPaginas}`. Cada item trae `id`, `numeroSeguimiento`, `estado`, `fecha`,
`fechaEstimadaResolucion`, `slaPausadoDesde`, `vencido`, `sinAtender`, `tipoReclamoId`, `tipoReclamoNombre`, `prioridad`,
`luminariaId`, `zona`, `usuarioNombre` y `hoja` (la vigente o, si no hay, la última).

**Sin atender:** está en `ASIGNADO` o `ESPERA_MATERIAL` pero en ninguna hoja de hoy o futura de una cuadrilla activa, así
que ningún técnico lo ve. Se resuelve sumándolo a otra hoja: conserva el estado, queda "Reasignado a la hoja de ruta #N"
en el historial y no se le avisa al vecino.

**Transiciones** (`EstadoReclamo`):

| Desde | Hacia |
|-------|-------|
| `PENDIENTE` | `ASIGNADO`, `RECHAZADO` |
| `ASIGNADO` | `ESPERA_EDEA`, `ESPERA_MATERIAL`, `RESUELTO`, `PENDIENTE` |
| `ESPERA_EDEA` | `RESUELTO`, `ASIGNADO`, `PENDIENTE`, solo con `respuesta-edea` |
| `ESPERA_MATERIAL` | `ASIGNADO`, `RESUELTO` |
| `RESUELTO` | `CERRADO`, `ASIGNADO` |
| `RECHAZADO` | `PENDIENTE` |
| `CERRADO` | — |

**Volver a `PENDIENTE`** (por cualquier camino) quita el reclamo de todas las hojas de hoy en adelante y deja en el
historial "Quitado de la hoja de ruta #N" por cada una. Las hojas pasadas y las reparaciones registradas no se tocan.

**Respuesta de EDEA:** es la única salida de `ESPERA_EDEA`. El ADMINISTRADOR responde por cualquier reclamo; el TECNICO,
solo por los de la hoja de hoy de su cuadrilla.

- `resuelto: true` → `RESUELTO`, sin reparación ni consumo de stock. `detalle` es opcional.
- `resuelto: false` → `ASIGNADO` si el reclamo está en una hoja de hoy o futura de una cuadrilla vigente; si no,
  `PENDIENTE`. `detalle` es obligatorio.
- `detalle` admite 200 caracteres y queda en el historial. En los dos casos se reanuda el plazo.
- Mientras el reclamo espera, `Reclamo.slaPausadoDesde` trae la fecha de inicio de la pausa.

---

## Fotos de reclamos

Base: `/api/reclamos/{reclamoId}/fotos`. Todos exigen sesión.

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| POST | `…/fotos` | `multipart/form-data`, campo `foto` | `201` `{id, tipoMime, tamanioBytes, fechaCarga}` | Una foto por request. Solo quien cargó el reclamo |
| GET | `…/fotos` | — | `200` lista con el mismo formato | Autor, TECNICO o ADMINISTRADOR |
| GET | `…/fotos/{fotoId}` | — | `200` `image/jpeg` o `image/png`, con `Cache-Control: no-store` | Mismos permisos. Como `<img>` no envía el token, el frontend la pide con `fetch` y la muestra desde memoria |

Errores: `400` (no es JPG ni PNG, archivo dañado, más de 30 megapíxeles o el reclamo ya tiene 3 fotos),
`403` (reclamo de otro vecino), `404` (reclamo o foto inexistente), `413` (más de 5 MB).

- **Validación:** el formato se decide por el contenido, no por el nombre ni el `Content-Type`.
- **Metadatos:** la imagen se vuelve a generar a partir de los píxeles, así que se descartan EXIF y GPS.
  El servidor **no** aplica la orientación EXIF: el frontend endereza, achica a 1600 px y pasa a JPEG
  antes de subir. Otro cliente que suba fotos tiene que hacer lo mismo.
- **Almacenamiento:** los archivos van a la carpeta de la variable de entorno `FOTOS_DIR` (por defecto
  `./data/fotos`, relativa a donde se ejecuta el backend), con nombre aleatorio; los datos, a la tabla
  `reclamo_foto` (migración V19). En producción conviene una ruta absoluta e **incluirla en el backup**
  junto con la base.
- **Retención: por definir.** No hay borrado automático de fotos. Mientras no haya una política, un
  reclamo con fotos tampoco se puede borrar con `DELETE /api/reclamos/{id}` (lo impide la clave foránea).

---

## Cuadrillas

Base: `/api/cuadrillas` (solo `ADMINISTRADOR`)

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/cuadrillas` | — | `200` `Cuadrilla[]` | |
| GET | `/api/cuadrillas/{id}` | — | `200` `Cuadrilla` / `404` | |
| POST | `/api/cuadrillas` | `Cuadrilla` (nombre) | `201` `Cuadrilla` | |
| PUT | `/api/cuadrillas/{id}` | `Cuadrilla` (nombre) | `200` `Cuadrilla` | |
| DELETE | `/api/cuadrillas/{id}` | — | `204` | Soft delete |

### Asignación de técnicos a cuadrillas

Base: `/api/cuadrilla-tecnicos` (solo `ADMINISTRADOR`)

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/cuadrilla-tecnicos/cuadrilla/{cuadrillaId}` | — | `200` `CuadrillaTecnico[]` | |
| GET | `/api/cuadrilla-tecnicos/tecnico/{tecnicoId}` | — | `200` `CuadrillaTecnico[]` | |
| POST | `/api/cuadrilla-tecnicos` | `CuadrillaTecnicoRequest` (cuadrillaId, tecnicoId) | `201` `CuadrillaTecnico` | Exige rol `TECNICO` y rechaza duplicados en la misma cuadrilla. Si el técnico estaba en otra cuadrilla, lo mueve |
| DELETE | `/api/cuadrilla-tecnicos/cuadrilla/{cuadrillaId}/tecnico/{tecnicoId}` | — | `204` | Desasigna al técnico sin dar de baja al usuario |
| DELETE | `/api/cuadrilla-tecnicos/{id}` | — | `204` | |

---

## Hojas de ruta

Base: `/api/hojas-de-ruta`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/hojas-de-ruta?desde=&hasta=&cuadrillaId=&pagina=&tamano=` | — | `200` `Pagina<HojaListado>` / `400` | Todos los parámetros son opcionales. De la fecha más nueva a la más vieja; 20 por página, máximo 100 |
| GET | `/api/hojas-de-ruta/{id}` | — | `200` `{hoja: HojaListado, reclamos: ReclamoDeHoja[]}` / `404` | Los reclamos van de mayor a menor prioridad |
| POST | `/api/hojas-de-ruta/con-reclamos` | `{cuadrillaId, fecha: "AAAA-MM-DD", reclamoIds: []}` | `201` `HojaListado` / `400` / `409` | RF-19. Crea la hoja y asigna los reclamos en una sola operación. Ver abajo |
| POST | `/api/hojas-de-ruta` | `HojaDeRuta` (cuadrillaId, fecha) | `201` `HojaDeRuta` | RF-19. Hoja vacía; el panel usa `con-reclamos` |
| DELETE | `/api/hojas-de-ruta/{id}` | — | `204` | ⚠️ Hard delete |

**`HojaListado`:** `id`, `fecha`, `cuadrillaId`, `cuadrilla`, `vigente` (de hoy o futura, de una cuadrilla activa),
`reclamos` (cuántos se le asignaron) y `pendientes` (cuántos siguen abiertos sin haber pasado después a otra hoja).

**`ReclamoDeHoja`:** los mismos campos que cada item de `GET /api/reclamos`, más `pasoA` (`{id, fecha, cuadrilla, vigente}`):
la última hoja a la que se lo reasignó después de esta, o `null`.

**`con-reclamos`:** o queda todo hecho o no queda nada.

- Acepta lo mismo que devuelve `GET /api/reclamos?porAsignar=true`: los `PENDIENTE` (pasan a `ASIGNADO` y se avisa al
  vecino) y los sin atender (conservan el estado, sin aviso). Los repetidos cuentan una vez.
- `409` si alguno ya está en otra hoja vigente o cambió de estado; `message` dice cuáles. Si dos personas asignan el
  mismo reclamo a la vez, entra una sola.
- `400` si falta un dato, la fecha es anterior a hoy, la cuadrilla no existe o está de baja, o un reclamo no existe.

### Hoja del día del técnico

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/hojas-de-ruta/mi-hoja-del-dia` | — | `200` `HojaDelDiaDTO[]` / `409` | RF-20. `409`: el técnico todavía no tiene cuadrilla |
| POST | `/api/hojas-de-ruta/mi-hoja-del-dia/reclamos/{id}/atender` | `ReparacionDTO` | `201` `ReparacionResponseDTO` / `400` / `409` | `observacion` obligatoria, hasta 255 caracteres. El mismo tope vale para la `observacion` de `PATCH /api/reclamos/{id}/estado` |

### Reclamos asignados a una hoja de ruta

Base: `/api/hoja-ruta-reclamos`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/hoja-ruta-reclamos/hoja/{hojaDeRutaId}` | — | `200` `HojaDeRutaReclamo[]` | RF-20 |
| POST | `/api/hoja-ruta-reclamos` | `HojaDeRutaReclamo` (reclamoId, hojaDeRutaId) | `201` `HojaDeRutaReclamo` | Un reclamo por request |
| POST | `/api/hoja-ruta-reclamos/batch` | `{hojaDeRutaId, reclamoIds: []}` | `201` | Suma reclamos a una hoja que ya existe, sin revisar si están en otra. El panel usa `con-reclamos` |
| DELETE | `/api/hoja-ruta-reclamos/{id}` | — | `204` | |

---

## Reparaciones

Base: `/api/reparaciones`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/reparaciones` | — | `200` `Reparacion[]` | |
| GET | `/api/reparaciones/{id}` | — | `200` `Reparacion` / `404` | |
| POST | `/api/reparaciones` | `Reparacion` (observacion, fecha) | `201` `Reparacion` | RF-14. ⚠️ No tiene `reclamoId` ni `componente` (RF-13 pendiente) |
| DELETE | `/api/reparaciones/{id}` | — | `204` | Hard delete |

### Técnicos que intervinieron

Base: `/api/reparacion-tecnicos`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/reparacion-tecnicos/reparacion/{reparacionId}` | — | `200` `ReparacionTecnico[]` | |
| POST | `/api/reparacion-tecnicos` | `ReparacionTecnico` (reparacionId, usuarioId) | `201` `ReparacionTecnico` | |

### Materiales usados en una reparación

Base: `/api/reparacion-materiales`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/reparacion-materiales/reparacion/{reparacionId}` | — | `200` `ReparacionMaterial[]` | |
| POST | `/api/reparacion-materiales` | `ReparacionMaterial` (reparacionId, materialId, cantidad) | `201` `ReparacionMaterial` | ⚠️ **No descuenta stock automáticamente** (RF-15 pendiente) |

---

## Materiales y stock

Base: `/api/materiales`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/materiales` | — | `200` `Material[]` | |
| GET | `/api/materiales/{id}` | — | `200` `Material` / `404` | |
| POST | `/api/materiales` | `Material` (nombre, cantidad) | `201` `Material` | |
| PATCH | `/api/materiales/{id}/stock?cantidad=N` | — (query param) | `200` `Material` | ⚠️ Fija el valor absoluto de `cantidad`, no lo incrementa/decrementa; no distingue ingreso de egreso (RF-16) |
| DELETE | `/api/materiales/{id}` | — | `204` | Soft delete |

Base: `/api/movimientos-stock`

| Método | Path | Body | Respuesta | Notas |
|--------|------|------|-----------|-------|
| GET | `/api/movimientos-stock` | — | `200` `MovimientoStock[]` | |
| GET | `/api/movimientos-stock/material/{materialId}` | — | `200` `MovimientoStock[]` | |
| POST | `/api/movimientos-stock` | `MovimientoStock` (reparacionId opcional, materialId, tipo, cantidad, fecha) | `201` `MovimientoStock` | Solo registra el movimiento; **no actualiza `Material.cantidad`** (queda desincronizado de `PATCH /stock`) |

---

## Endpoints pendientes (no implementados aún)

| Endpoint sugerido | RF | Propósito |
|--------------------|----|-----------|
| `POST /api/auth/login` | RF-03 | Login con DNI + contraseña, devuelve JWT |
| `GET /api/reclamos/propios` | — | Listar reclamos del usuario autenticado |
| `GET /api/componentes` | RF-13 | Catálogo de componentes (lámpara, fotocontrol, balasto, cableado) |
| `GET /api/reportes/reclamos-por-zona` | RF-21 | Indicador para dashboard administrativo |
| `GET /api/reportes/tiempo-promedio-resolucion` | RF-21 | Indicador para dashboard administrativo |
| `GET /api/reportes/consumo-materiales` | RF-21 | Indicador para dashboard administrativo | 