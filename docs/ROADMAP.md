# Roadmap — Sistema de Alumbrado Público (Municipalidad de Lobería)

## 🎯 Objetivo

Desarrollar un sistema web para la gestión integral de reclamos de alumbrado público, permitiendo a
vecinos registrar y consultar reclamos, y a técnicos y administradores gestionar su resolución, en línea
con la Especificación de Requisitos Funcionales (RF-01 a RF-21).

---

## 📌 Resumen ejecutivo del estado actual

El backend tiene resuelta la base de datos (PostGIS + Flyway), el modelo de dominio completo (13
entidades) y CRUDs funcionales para casi todos los recursos. Lo que falta para pasar de "prototipo
funcional" a "sistema alineado con los RF" es, en este orden:

1. ~~**Seguridad real**~~ ✅ Implementado: JWT + `@PreAuthorize` + `GlobalExceptionHandler`. Login con DNI/contraseña, BCrypt, filtro de autenticación.
2. **Reglas de negocio pendientes**: validación de transiciones y pausa de SLA en ESPERA_EDEA (RF-17) completadas; el tiempo estimado considera prioridad, zona y carga de cuadrillas (RF-10).
3. **Notificaciones** (RF-12): estructura lista para mail y WhatsApp, apagada por defecto (solo log). Falta conectar las cuentas reales: ver [`NOTIFICACIONES.md`](./NOTIFICACIONES.md).
4. **Frontend**: base implementada en `frontend/` (React + Vite, versión desktop y mobile para los tres roles). Gestión de usuarios/cuadrillas y alta de luminarias por clic en el mapa implementadas.
5. ~~**Reportes** (RF-21)~~ ✅ Endpoints de agregación listos; falta el dashboard en el frontend.

---

## 🔎 Trazabilidad RF → Estado de implementación

| RF | Descripción | Estado | Detalle |
|----|-------------|--------|---------|
| RF-01 | Registro de vecinos | 🟢 Completo | `POST /api/auth/registro` auto-registra vecinos (fuerza rol VECINO). Validación de formato (DNI de 7 u 8 dígitos, email) y unicidad de DNI y email. Contraseña hasheada con BCrypt. Regla para contraseñas nuevas (`ReglaPassword`): mínimo 8 caracteres, una mayúscula, solo letras y números; el login no la exige |
| RF-02 | Roles y permisos | 🟢 Completo | `Usuario.rol` es enum (`VECINO`, `TECNICO`, `ADMINISTRADOR`). Endpoints protegidos con `@PreAuthorize`. `GlobalExceptionHandler` traduce errores a 400/401/403 |
| RF-03 | Autenticación (DNI + contraseña) | 🟢 Completo | Login con `POST /api/auth/login` (DNI + contraseña). JWT firmado con HS256, filtro `JwtAuthenticationFilter`, `SecurityConfig` protege todos los endpoints excepto `/api/auth/**`. DNI obligatorio y único (migración V8). Recuperación de contraseña por mail (`POST /api/auth/recuperar` y `/restablecer`, migración V18): token de un solo uso que vence a los 30 minutos, del que se guarda solo el hash; respuesta genérica y límite por cuenta y por IP. Al cambiar la contraseña se cierran las sesiones abiertas (`usuario.version_sesion` dentro del JWT). **Requiere el mail activado**: ver [`NOTIFICACIONES.md`](./NOTIFICACIONES.md) |
| RF-04 | Alta/baja/edición de usuarios (Admin) | 🟢 Completo | CRUD con soft delete, restringido a ADMINISTRADOR con `@PreAuthorize`. Validación de unicidad de DNI y email. Validación de rol TECNICO al asignar a cuadrilla |
| RF-05 | Mapa de luminarias con semáforo de estado | 🟢 Backend listo | `GET /api/luminarias/mapa` devuelve cada punto con color (verde: sin reclamos activos; amarillo: reclamo activo de prioridad media/baja; rojo: prioridad alta o sin servicio confirmado —ESPERA_EDEA o luminaria fuera de servicio—) y `marcaGris` para zonas con `area_urbana = false` (Napaleufú, Paraje Dos Naciones; migración V10). `GET /api/luminarias/{id}/detalle` (solo TECNICO/ADMINISTRADOR) expone tecnología (LED/Halógeno), potencia, columna y la observación del vecino de los reclamos activos (`Reclamo.observacion`). `GET /api/luminarias` oculta tipo/potencia/columna al rol Vecino. Falta el frontend |
| RF-06 | Alta de nuevos puntos de luz | 🟢 Completo | `POST /api/luminarias` (solo ADMINISTRADOR) exige coordenadas (con validación de rango), tipo (`LED` o `Halógeno`, se normaliza) y zona activa; estado inicial "Funciona". Devuelve `LuminariaResponseDTO` y el punto aparece de inmediato en `GET /api/luminarias/mapa`. Alta por clic en el mapa de gestión (frontend): el administrador activa "Agregar luminaria", elige el punto, completa zona/tecnología, confirma el resumen y se guarda con `POST /api/luminarias`; los errores del servidor se muestran en el diálogo |
| RF-07 | Creación de reclamo por tipificación | 🟢 Completo | `ReclamoService.saveFromDTO()` exige luminaria (punto en el mapa) y tipo de reclamo del catálogo `tipo_reclamo` (7 opciones exigidas); el usuario se toma del JWT, no del body |
| RF-08 | Número de seguimiento único | 🟢 Completo | Secuencia `reclamo_numero_seq` + formato `REC-YYYY-NNNNN`, búsqueda por `GET /api/reclamos/seguimiento/{n}` |
| RF-09 | Prioridad automática por tipo | 🟢 Completo (dato) | `TipoReclamo.prioridad` seedeado; falta que el color del mapa (RF-05) y el orden de cola de trabajo lo usen |
| RF-10 | Tiempo estimado de resolución | 🟢 Completo | `TiempoEstimadoService` calcula el plazo al crear el reclamo: base por prioridad (24/72/168 h) + 24 h si la zona está fuera del Área Urbana + 24 h por cada jornada completa de cola (reclamos PENDIENTE/ASIGNADO de igual o mayor prioridad, con capacidad de 8 reclamos por cuadrilla activa por día). Define `fecha_limite` y se recalcula al salir de ESPERA_EDEA (RF-17) |
| RF-11 | Panel "Paquete de Reclamo" | 🟢 Completo | `GET /api/reclamos/{id}/paquete` (solo TECNICO/ADMINISTRADOR) devuelve reporte del vecino (nombre, DNI, email) + tipificación con prioridad + estado + historial de estados + observaciones de la cuadrilla (RF-14: reparaciones asociadas con técnicos y componentes averiados) en una sola respuesta (`ReclamoPaqueteDTO`) |
| RF-12 | Devolución/notificación al vecino | 🟡 Parcial | Avisos por mail y WhatsApp al crear el reclamo, al cambiar de estado y al registrar la reparación, solo con consentimiento del vecino por canal (registro y perfil, `GET/PUT /api/perfil/notificaciones`). Se guardan en `notificacion` en la misma transacción del evento (migración V17) y los envía un proceso aparte con reintentos. **Apagado por defecto: solo se escribe en el log.** Falta conectar las cuentas reales; el cliente de WhatsApp está probado solo contra un servidor simulado. Ver [`NOTIFICACIONES.md`](./NOTIFICACIONES.md) |
| RF-13 | Diagnóstico técnico (componente roto) | 🟢 Completo | Entidad/catálogo `Componente` con su CRUD (`ComponenteController`/`Service`/`Repository`), relacionada a `Reparacion` vía `ReparacionComponente` para registrar qué componente se diagnosticó roto |
| RF-14 | Observaciones del técnico | 🟢 Completo | `POST /api/reparaciones` carga `Reparacion.observacion` (texto libre) al registrar la reparación, marca el reclamo como RESUELTO y queda asociada al reclamo; `GET /api/luminarias/{id}/historial` (TECNICO/ADMINISTRADOR) expone ese historial de observaciones agrupado por punto de luz, a través de todos sus reclamos, como respaldo de auditoría |
| RF-15 | Descuento automático de stock | 🟢 Completo | `ReparacionMaterialService.addMaterial()` genera un `MovimientoStock` de tipo EGRESO y `registrarMovimiento()` descuenta de `Material.cantidad`, validando stock suficiente. Operación `@Transactional` |
| RF-16 | Alta y reposición de stock | 🟢 Completo | `registrarMovimiento()` distingue INGRESO (suma a `Material.cantidad`) y EGRESO (resta), y cada movimiento queda registrado como `MovimientoStock` con su tipo y fecha |
| RF-17 | Estado "Espera de conexión / Alta EDEA" | 🟢 Completo | `Reclamo.estado` es enum `EstadoReclamo` con validación de transiciones e historial (`ReclamoHistorial`). Al pasar a ESPERA_EDEA se pausa el SLA (`sla_pausado_desde`); se sale solo registrando la respuesta de EDEA (`POST /api/reclamos/{id}/respuesta-edea`: RESUELTO, o ASIGNADO/PENDIENTE según tenga una hoja de ruta vigente) y ahí se corre `fecha_limite` por el tiempo pausado, se acumula `minutos_pausa` y se recalcula `tiempoEstimado` informado al vecino. Mientras está pausado, `fechaEstimadaResolucion` se devuelve en null con `slaPausado = true` (migración V11) |
| RF-18 | Indicador de disponibilidad de materiales | 🟢 Completo | Cada `Componente` tiene su material de repuesto (`componente.material_id`, migración V12). Al registrar la reparación (diagnóstico, RF-13) `DisponibilidadMaterialService` verifica el stock de los repuestos y de los materiales usados: si falta alguno (los faltantes no se descuentan) el reclamo pasa a `ESPERA_MATERIAL` en vez de `RESUELTO` y se corre el plazo 72 h (RF-10). La respuesta de `POST /api/reparaciones` y el paquete de reclamo (RF-11) incluyen `disponibilidadMateriales`; el vecino solo ve el estado y el tiempo estimado |
| RF-19 | Creación de hoja de ruta | 🟢 Completo | CRUD de `HojaDeRuta` y de `HojaDeRutaReclamo`. Alta masiva con `POST /api/hoja-ruta-reclamos/batch` (recibe `hojaDeRutaId` + lista de `reclamoIds`, valida existencia y evita duplicados) |
| RF-20 | Visualización/actualización de hoja de ruta por Técnico | 🟢 Completo | `GET /api/hojas-de-ruta/mi-hoja-del-dia` (solo TECNICO) devuelve las hojas del día de la cuadrilla del técnico autenticado con sus reclamos (estado, tipo, prioridad, zona, observación del vecino, fecha límite), ordenados por prioridad. `POST /api/hojas-de-ruta/mi-hoja-del-dia/reclamos/{reclamoId}/atender` marca el reclamo como atendido cargando diagnóstico (RF-13), observaciones obligatorias (RF-14) y materiales usados (RF-15); queda RESUELTO o en ESPERA_MATERIAL según stock (RF-18). `PATCH /api/reclamos/{id}/estado` ya no permite pasar a RESUELTO sin diagnóstico |
| RF-21 | Panel de reportes e indicadores | 🟢 Backend listo | `GET /api/reportes/dashboard` (solo ADMINISTRADOR, período opcional `?desde=&hasta=`) devuelve reclamos por zona (activos/resueltos/rechazados), tiempo promedio de resolución general y por tipo (descontando espera EDEA) con % dentro de plazo, reparaciones por cuadrilla y por mes, y consumo/inversión en materiales. También por separado en `/api/reportes/reclamos-por-zona`, `/tiempo-resolucion`, `/reparaciones` y `/materiales`. Precio unitario en `material` y en cada `movimiento_stock` (migración V13, `PATCH /api/materiales/{id}/precio`). Falta el dashboard en el frontend |

**Leyenda:** 🟢 Completo · 🟡 Parcial / simplificado · 🔴 Pendiente

---

## 🗺️ Roadmap por fases

### Fase 0 — Infraestructura y datos ✅

* [x] PostgreSQL + PostGIS + Flyway
* [x] Migración SHP → GeoJSON (ogr2ogr) y reproyección a EPSG:4326
* [x] Zonas creadas y asociadas a luminarias
* [x] Estructura inicial del backend y CRUDs base

---

### Fase 1 — Backend, autenticación y roles (RF-01 a RF-04)

**Usuarios y autenticación**
* [x] Hash de contraseñas con BCrypt al dar de alta un usuario
* [x] Regla de contraseña (mínimo 8, una mayúscula, solo letras y números) en el registro, el alta y el cambio por el administrador
* [x] Endpoint de login (`POST /api/auth/login`) validando DNI + contraseña
* [x] Emisión de JWT con `JwtService` y configuración de expiración
* [x] Filtro de seguridad (`JwtAuthenticationFilter` / `OncePerRequestFilter`) que protege todos los endpoints
* [x] Recuperación de contraseña por mail, con cierre de las sesiones abiertas (envío real pendiente de la cuenta SMTP: Fase 7)
* [ ] Verificación del mail al registrarse (hoy un mail mal escrito impide recuperar la contraseña)
* [ ] Cambio de contraseña desde el perfil

**Roles**
* [x] Convertir `Usuario.rol` en enum (`VECINO`, `TECNICO`, `ADMINISTRADOR`)
* [x] Protección de endpoints por rol con `@PreAuthorize`
* [x] Reglas: solo Admin da de alta Técnicos/Administradores; Vecino se auto-registra vía `/api/auth/registro`

**Administración de usuarios**
* [x] Validar unicidad de DNI (además del email ya validado). DNI obligatorio (`NOT NULL`) y único (migración V8)
* [x] Validar que solo usuarios `TECNICO` puedan asociarse a una `Cuadrilla`
* [x] Evitar técnicos duplicados en una cuadrilla (`CuadrillaTecnicoService` valida duplicados)

---

### Fase 2 — Reclamos (RF-07 a RF-11, RF-17, RF-18)

* [x] Crear reclamo, asociar luminaria/tipo, generar número de seguimiento y tiempo estimado
* [x] Asociar automáticamente el usuario autenticado al reclamo (sale del JWT, no del body)
* [x] Consultar reclamos propios (Vecino) e impedir ver reclamos de terceros: `GET /api/reclamos/mis-reclamos` (solo VECINO, toma el usuario del JWT)
* [x] Filtros: por estado, zona y tipo de reclamo en `GET /api/reclamos` (solo ADMINISTRADOR, paginado; también por fecha, vencidos, sin atender y texto)
* [x] Definir máquina de estados de `Reclamo` con enum `EstadoReclamo` y validación de transiciones
* [x] Estado "Espera de conexión / Alta por EDEA": pausa de SLA + recálculo de tiempo estimado (RF-17)
* [x] Tiempo estimado considerando carga de cuadrillas y zona, no solo prioridad (RF-10): `TiempoEstimadoService`
* [x] Endpoint "Paquete de Reclamo" (RF-11): `GET /api/reclamos/{id}/paquete` con `ReclamoPaqueteDTO` (vecino + tipo + prioridad + luminaria + historial + observaciones de la cuadrilla)
* [x] Indicador de disponibilidad de materiales en el paquete de reclamo (RF-18), sin exponer stock al Vecino
* [x] Historial de estados del reclamo (tabla de auditoría o eventos)
* [x] Notificación al vecino ante cada cambio de estado (estructura lista, envío real apagado: Fase 7)

---

### Fase 3 — Cuadrillas y hojas de ruta (RF-19, RF-20)

**Cuadrillas** ✅ mayormente completo
* [x] CRUD, soft delete, asignación/eliminación de técnicos
* [x] Validar rol `TECNICO` al asignar a cuadrilla

**Hojas de ruta**
* [x] CRUD básico de `HojaDeRuta` y `HojaDeRutaReclamo`
* [x] Endpoint de alta masiva: agrupar varios reclamos pendientes en una hoja de ruta de una sola vez (RF-19) — `POST /api/hoja-ruta-reclamos/batch`
* [x] Vista "hoja de ruta del día" filtrada por cuadrilla/técnico autenticado (RF-20) — `GET /api/hojas-de-ruta/mi-hoja-del-dia`
* [x] Al marcar un reclamo como atendido desde la hoja de ruta, disparar el flujo de diagnóstico (RF-13) y observaciones (RF-14): `POST /api/hojas-de-ruta/mi-hoja-del-dia/reclamos/{reclamoId}/atender`

---

### Fase 4 — Reparaciones y stock (RF-13 a RF-16, RF-18)

**Reparaciones**
* [x] Registrar reparación con observación y fecha
* [x] Asociar técnicos a la reparación
* [x] Catálogo de componentes (`lámpara`, `fotocontrol`, `balasto`, `cableado`, etc.) — nueva entidad `Componente`
* [x] Relacionar `Reparacion` con el componente diagnosticado como roto (RF-13)
* [x] Asociar reparación al reclamo que la originó (hoy `Reparacion` no tiene FK a `Reclamo`)

**Materiales / Stock**
* [x] CRUD de materiales
* [x] Registrar consumo de materiales por reparación (`ReparacionMaterial`)
* [x] Registrar movimientos de stock (`MovimientoStock`) como registro histórico
* [x] **Descuento automático real**: que registrar un `ReparacionMaterial` genere un `MovimientoStock` de tipo egreso y reste de `Material.cantidad` (RF-15)
* [x] Distinguir movimientos de tipo ingreso/egreso al reponer stock (RF-16)
* [x] Indicador de stock insuficiente al diagnosticar una rotura (RF-18)

---

### Fase 5 — Frontend (en progreso)

**Base**
* [x] Inicializar React + TypeScript + Tailwind CSS (Vite, SPA sin SSR, build estático para Apache)
* [x] Routing y manejo de sesión/JWT, rutas protegidas por rol
* [x] Versión desktop y mobile de todas las pantallas

**Vecino**
* [x] Registro, login y recuperación de contraseña
* [x] Crear reclamo seleccionando luminaria en el mapa (RF-07)
* [x] Consultar estado y número de seguimiento propios (RF-08, RF-10)
* [x] Adjuntar hasta 3 fotos al reclamo (opcional), comprimidas en el celular; el técnico las ve en el detalle
* [x] Botón flotante de WhatsApp para consultar a la municipalidad (pantallas públicas, mapa y Mis reclamos; no en los pasos del reclamo). Se activa con `VITE_WHATSAPP_NUMERO`; sin esa variable no se muestra
* [x] Mapa del vecino simplificado: dos colores ("Sin avisos" / "Ya la reportaron"), se elige la luz más cercana al toque (22 px) y "Usar mi ubicación" (queda en el teléfono; en producción necesita HTTPS)
* [ ] Definir el número de WhatsApp de la municipalidad y cargarlo en el build de producción
* [x] Aviso breve de privacidad en el registro: qué datos se guardan y para qué
* [ ] **A validar con la municipalidad:** el texto de ese aviso de privacidad, que hoy es provisorio (`frontend/src/pages/Registro.tsx`)
* [x] Búsqueda por calle, altura y esquina, y "Cerca de España 202", con un archivo propio de calles de OpenStreetMap (las luminarias no tienen dirección cargada). Se busca en el teléfono: no se manda lo que escribe el vecino
* [ ] Verificar en el lugar cuál es Luro y cuál Albarellos: en OpenStreetMap las alturas de una están sobre la otra
* [x] Flujo del reclamo en dos pasos también en escritorio, sin la frase de los términos de uso y con nombres simples solo para el vecino ("Luz apagada o quemada", "Cables sueltos"); los paneles internos siguen con el nombre del catálogo
* [x] Confirmación con plazo estimado, número de seguimiento para copiar y acceso al reclamo
* [ ] Detalle del reclamo para el vecino, con línea de tiempo y motivo de rechazo
* [ ] Definir la política de retención de las fotos (hoy no se borran)
* [ ] Pantalla para que el vecino y el administrador vean las fotos (la API ya lo permite)
* [ ] Probar la carga de fotos en un iPhone real (cámara y galería)

**Técnico**
* [x] Ver hoja de ruta del día (RF-20), con lo escalado aparte y los plazos vencidos o que vencen hoy
* [x] "Cómo llegar": abre el mapa del celular en la luminaria
* [x] Diagnóstico de reparación: componente roto + observaciones + materiales usados (RF-13, RF-14, RF-15)
* [x] Escalar a espera EDEA / reagendar (RF-17)

**Administrador**
* [x] Mapa de gestión con semáforo de estado, detalle e historial por luminaria (RF-05, RF-14)
* [x] Alta de puntos de luz desde el mapa (RF-06), con confirmación previa y errores del servidor visibles
* [x] Armado de hoja de ruta (RF-19) y gestión de stock: alta, ingreso y egreso (RF-16)
* [x] Gestión de usuarios (RF-04): alta, edición, baja y asignación de técnicos a cuadrilla
* [x] Gestión de cuadrillas (alta/edición/baja) y de sus técnicos
* [x] Panel de reportes (RF-21)

---

### Fase 6 — Mapas y geolocalización (RF-05, RF-06)

* [x] Integrar Leaflet + react-leaflet
* [x] Endpoint con color según estado/prioridad de reclamos activos (RF-05): `GET /api/luminarias/mapa`. Falta renderizarlo con Leaflet
* [x] Marca gris para puntos fuera de Área Urbana (Napaleufú, Paraje Dos Naciones): campo `marcaGris` según `zona.area_urbana`
* [x] Detalle por clic con datos técnicos (LED/Halógeno) visible solo para Técnico/Admin: `GET /api/luminarias/{id}/detalle`
* [x] Endpoint de alta de luminaria con validación (RF-06): `POST /api/luminarias`
* [x] Alta de luminaria haciendo clic en el mapa (RF-06, frontend)
* [x] Filtrar luminarias por estado y zona con query params en `GET /api/luminarias`
* [ ] Optimizar consultas espaciales con índices GIST (ya existe `idx_luminaria_coordenadas`)

---

### Fase 7 — Notificaciones (RF-12)

* [x] Dependencia `spring-boot-starter-mail`
* [x] Textos de los avisos en un solo lugar (alta de reclamo, cambio de estado, reparación): `TextosNotificacion`, texto simple sin Thymeleaf
* [x] Aviso automático en la misma transacción del evento, con envío aparte, reintentos y paso a `FALLIDA`
* [x] Canal (mail/WhatsApp) según el consentimiento y el dato de contacto del vecino, con baja desde el perfil
* [ ] Conectar la cuenta SMTP real
* [ ] Cuenta de WhatsApp Business, plantillas aprobadas y validación del cliente contra la API real de Meta
* [ ] Confirmación de entrega y baja respondiendo "BAJA" por WhatsApp (webhook)
* [ ] Política de retención de la tabla `notificacion`

---

### Fase 8 — Reportes (RF-21)

* [x] Endpoint: reclamos agrupados por zona
* [x] Endpoint: tiempo promedio de resolución (general y por tipo)
* [x] Endpoint: reparaciones realizadas por período/cuadrilla
* [x] Endpoint: consumo/inversión en materiales
* [ ] Dashboard administrativo consumiendo estos endpoints

---

### Fase 9 — Testing y calidad

* [x] Tests unitarios de Services (`UsuarioServiceTest`, `JwtServiceTest`, `CustomUserDetailsServiceTest`, `AuthControllerTest`)
* [x] Tests de Controllers con autorización por rol (`AutorizacionPorRolTest`): matriz completa de la API (401 sin token, 403 con rol no permitido, pasa con rol permitido), mapa público y endpoints de auth públicos
* [x] Tests de integración Reclamo → Reparación → Stock (`FlujoReclamoReparacionStockIntegrationTest`, 7 casos con app, JWT, JPA y Flyway reales): flujo con stock, falta de material → `ESPERA_MATERIAL` y reposición, permisos del técnico, validaciones y stock no negativo. Usan la base propia `alumbrado_it` del Postgres del `docker-compose` (no tocan `alumbrado_db`) y se omiten si no hay Postgres
* [x] Cerrada la brecha de endpoints sin `@PreAuthorize` (un VECINO podía, p. ej., registrar movimientos de stock): `/api/movimientos-stock/**`, `/api/hojas-de-ruta` (salvo `mi-hoja-del-dia`, que sigue siendo TECNICO), `/api/hoja-ruta-reclamos/**`, `POST/PUT/DELETE /api/zonas` y `POST/DELETE /api/tc` quedan solo para ADMINISTRADOR; `/api/reparacion-materiales` y `/api/reparacion-tecnicos` para TECNICO y ADMINISTRADOR; los `GET` de zonas y tipos de reclamo siguen abiertos a cualquier sesión
* [ ] Documentación con Swagger/OpenAPI
* [ ] Validación de endpoints con Postman

---

### Fase 10 — Deploy

* [ ] Variables de entorno (credenciales DB, JWT secret, mail, `APP_FRONTEND_URL`, `VITE_WHATSAPP_NUMERO` al compilar el frontend). Las fotos ya usan `FOTOS_DIR`
* [ ] `FORWARD_HEADERS_STRATEGY=native` detrás de Apache, con el puerto del backend cerrado al resto (ver `NOTIFICACIONES.md`)
* [ ] Backup de la carpeta de fotos junto con la base
* [ ] Dockerizar backend y frontend
* [ ] CI/CD
* [ ] Dominio + HTTPS
* [ ] Monitoreo y logs

---

## 📊 Progreso

| Área                      | Progreso |
| -------------------------- | -------: |
| Infraestructura / Datos    |       🟢 |
| Autenticación y roles      |       🟢 |
| Usuarios (ABM)             |       🟢 |
| Reclamos (creación)        |       🟢 |
| Reclamos (filtros)         |       🟢 |
| Reclamos (paquete RF-11)   |       🟢 |
| Reclamos (estados/SLA/EDEA)|       🟢 |
| Cuadrillas                 |       🟢 |
| Hojas de ruta               |       🟢 |
| Reparaciones (diagnóstico) |       🟢 |
| Stock (descuento auto)     |       🟢 |
| Notificaciones             |       🟡 |
| Mapas (frontend)           |       🟢 |
| Reportes                   |       🟡 |
| Frontend general           |       🟡 |
| Testing                    |       🟡 |
| Deploy                     |       🔴 |

### Referencia
🟢 Completado · 🟡 En progreso / parcial · 🔴 Pendiente

---

## 🚀 Próximos objetivos priorizados

1. ~~**Seguridad**~~ ✅ Completado.
2. ~~**Paquete de Reclamo (RF-11)**~~ ✅ Completado.
3. ~~**Alta masiva en hoja de ruta (RF-19)**~~ ✅ Completado.
4. ~~**Pausa de SLA en ESPERA_EDEA** (RF-17)~~ ✅ Completado.
5. ~~Iniciar el **frontend**~~ ✅ Base implementada en `frontend/`. Gestión de usuarios/cuadrillas y alta de luminarias desde el mapa también completadas.
6. Notificaciones y reportes, una vez estabilizado el flujo core.