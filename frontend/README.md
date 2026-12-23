# Frontend — SIGAPM (Lobería)

**SIGAPM** — Sistema Integral de Gestión de Alumbrado Público Municipal.

SPA en **React + TypeScript + Vite**, con Tailwind CSS (tipografía Plus Jakarta Sans), Leaflet (react-leaflet) para el mapa y Recharts
para el dashboard. No usa SSR: el build genera archivos estáticos que se sirven desde Apache.

Todas las pantallas tienen versión **desktop** y **mobile** (el corte es a 768 px).

## Requisitos

- Node.js 22 o superior (probado con 22 y 24)
- Backend corriendo (por defecto en `http://localhost:8080`)

## Desarrollo

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

El servidor de Vite reenvía `/api` al backend (el backend no tiene CORS configurado, así que el
proxy evita problemas de origen cruzado). Para apuntar a otro backend:

```bash
BACKEND_URL=http://localhost:8081 npm run dev
```

Otros comandos: `npm run lint`, `npm run build`, `npm run preview` (sirve el build localmente).

## Variables de entorno

Ver `.env.example`. Se pueden definir en un `.env.local` (no se versiona).

| Variable         | Uso                                                                 | Default                 |
|------------------|---------------------------------------------------------------------|-------------------------|
| `VITE_API_URL`   | URL base de la API usada por el navegador                           | `/api`                  |
| `VITE_BASE_PATH` | Subcarpeta donde se publica la app en Apache (ej. `/alumbrado/`)    | `/`                     |
| `VITE_WHATSAPP_NUMERO` | Número del botón flotante de WhatsApp (ver abajo). Vacío o inválido: el botón no se muestra | — |
| `VITE_WHATSAPP_MENSAJE` | Mensaje que aparece ya escrito en el chat | `Hola, quiero hacer una consulta sobre el alumbrado público` |
| `BACKEND_URL`    | Solo desarrollo: destino del proxy de `/api`                        | `http://localhost:8080` |

Las variables `VITE_*` quedan fijas al compilar: si cambian hay que volver a correr `npm run build` (o reiniciar
`npm run dev`).

### Botón de WhatsApp

Con `VITE_WHATSAPP_NUMERO` definido aparece un botón fijo abajo a la derecha que abre un chat con la municipalidad.

- **Formato:** internacional, solo dígitos, sin `+`, espacios ni guiones: `549` + código de área + número para un
  celular (`5492262XXXXXX`), o `54` + código de área + número para una línea fija con WhatsApp Business. Solo se
  aceptan números argentinos. Si el botón no aparece, revisar primero el formato.
- **Mensaje:** si tiene un `#`, va entre comillas; si no, el archivo `.env` lo toma como comentario.
- **Dónde se ve:** en el mapa público, las pantallas de acceso y todas las del vecino. No está en los paneles de
  administrador ni de técnico.
- **Al agregar una pantalla** con algo en esa esquina, dejarle lugar con `siHayWhatsapp()` (`utils/whatsappConfig.ts`).

### Archivo de calles

La búsqueda por calle y altura o por esquina, y el "Cerca de España 202", salen de `src/datos/calles-loberia.json`:
145 calles de Lobería, Tamangueyú y Pieres con su trazado y, donde hay, sus alturas. El navegador lo baja una vez y
busca ahí: **lo que escribe el vecino no se manda a ningún servidor**.

Para actualizarlo (a mano, cuando cambian las calles; no lo hace el build):

```bash
npm run calles                        # baja los datos de Overpass, el servicio de consultas de OpenStreetMap
npm run calles -- --desde osm.json    # usa una respuesta de Overpass ya guardada
```

- Overpass es público y a veces está saturado: el script reintenta y, si no puede o los datos vienen incompletos, no
  cambia el archivo.
- Hay una calle por renglón: revisar el `git diff` y correr `npx playwright test calles` antes de guardar el cambio.
- Para corregir un nombre o una altura, editarlo en [OpenStreetMap](https://www.openstreetmap.org) y volver a correr
  el script. Lo que se cambie en el archivo se pierde en la próxima actualización.
- **Sin alturas:** Pieres, Acceso, Zona 227 y casi todo Tamangueyú. Ahí la búsqueda lleva a la calle y pide tocar la
  luz en el mapa.
- **Luro y Albarellos:** en OpenStreetMap las alturas de una están sobre la otra. El script las descarta hasta que
  alguien que conozca el lugar lo corrija.
- Si Apache no comprime JSON, agregarlo a `mod_deflate` (`application/json`): baja de 41 KB a 12 KB.

**Licencia:** los datos son © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright).
`calles-loberia.json` es una base de datos derivada y se comparte con la misma licencia,
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/), aparte de la del resto del
código. El crédito a OpenStreetMap que aparece en el mapa no se puede sacar.

## Tests end-to-end (Playwright)

Los tests de `e2e/` recorren la aplicación en un navegador real contra el backend real.

Requisitos:

- Backend corriendo en `http://localhost:8080` (o indicar otro con `E2E_API_URL`).
- Un usuario **administrador** existente, pasado por variables de entorno.
- Google Chrome instalado (se usa el del sistema; con `E2E_CHANNEL=chromium` se usa el de Playwright).

```bash
E2E_ADMIN_DNI=<dni> E2E_ADMIN_PASSWORD=<contraseña> npm run test:e2e
npm run test:e2e:ui      # modo interactivo
npx playwright show-report
```

El flujo de `recuperar-password.spec.ts` lee el link del log del backend: hay que correrlo con
`SPRING_PROFILES_ACTIVE=dev` y pasar el archivo del log en `E2E_BACKEND_LOG`. Sin esa variable, esos dos tests se omiten.

Si no hay un servidor de Vite levantado, Playwright lo inicia solo. Cada test crea sus propios datos
(usuarios con DNI 90.000.000+, cuadrillas y materiales con sufijo único), así que se pueden correr
varias veces sobre la misma base, pero esos datos quedan cargados: conviene usar una base de desarrollo.

| Archivo | Qué cubre |
|---------|-----------|
| `auth.spec.ts` | Login, mostrar/ocultar contraseña, registro con validaciones y cuenta repetida, permisos por rol |
| `reglas.spec.ts` | Unitarios de la validación de DNI y email y del vencimiento de los reclamos. No usa navegador ni backend |
| `ingreso.spec.ts` | El reclamo no se pierde al ingresar, registrarse o si vence la sesión; mensajes de error propios |
| `recuperar-password.spec.ts` | Recuperación de contraseña: pedido, link, cambio, sesión vieja y link reutilizado |
| `admin-usuarios.spec.ts` | Alta, edición, baja, duplicados, búsqueda y filtros de usuarios |
| `admin-stock.spec.ts` | Alta de material, ingresos, egresos y egreso mayor al stock |
| `tecnico.spec.ts` | Técnico sin cuadrilla, tope de caracteres, "Cómo llegar", y hoja de ruta con lo escalado aparte y los vencimientos |
| `flujo-reclamo.spec.ts` | Reclamo de punta a punta: vecino → administrador → técnico → vecino |
| `espera-edea.spec.ts` | Reclamo en espera de EDEA: respuestas del técnico y del administrador, y lo que ve el vecino |
| `admin-reclamos.spec.ts` | Reclamos del administrador: filtros, páginas, rechazar, cerrar, devolver, reasignar uno sin atender, EDEA y celular |
| `admin-hojas.spec.ts` | Hojas de ruta: listado, detalle, a qué hoja pasó cada reclamo, devolver uno y dárselo a otra cuadrilla, armado eligiendo de varias páginas, choque con otra persona y celular |
| `nuevo-reclamo.spec.ts` | Pasos 1 y 2 del reclamo, avisos, fotos, envío fijo abajo, confirmación y "reducir movimiento" |
| `whatsapp.spec.ts` | Botón de WhatsApp: validación del número, link, pantallas donde va y que no tape nada. Levanta su propio Vite con la API simulada: no usa el backend |
| `calles.spec.ts` | Unitarios de la búsqueda sobre el archivo de calles: normalización, altura, esquina, abreviaturas, errores de tipeo y sin resultado. No usa navegador ni backend |
| `mapa-vecino.spec.ts` | Mapa del vecino con la API simulada: toque cercano, búsqueda por calle, "Cerca de…" y ubicación |
| `admin-paneles.spec.ts` | Mapa, dashboard, navegación lateral y versión mobile |

## Despliegue en Apache

```bash
npm ci
npm run build        # genera dist/
```

Copiar el contenido de `dist/` al `DocumentRoot` (o subcarpeta) de Apache. `dist/.htaccess` redirige
todas las rutas a `index.html` para que funcione la navegación de la SPA (requiere `mod_rewrite` y
`AllowOverride All`). Si se publica en una subcarpeta, compilar con `VITE_BASE_PATH=/subcarpeta/` y
ajustar `RewriteBase` en el `.htaccess`.

Para que el navegador acceda a la API en el mismo origen, configurar el proxy en el VirtualHost
(requiere `mod_proxy` y `mod_proxy_http`):

```apache
ProxyPreserveHost On
ProxyPass        /api http://localhost:8080/api
ProxyPassReverse /api http://localhost:8080/api
```

## Estructura

```
src/
├── api/          cliente HTTP (token JWT, manejo de errores) y endpoints por recurso
├── auth/         sesión (login, rol, rutas protegidas)
├── components/   mapa, badges, leyenda, modal, estados de carga/error
├── datos/        calles de Lobería (OpenStreetMap, licencia ODbL)
├── layouts/      VecinoLayout (barra inferior en mobile / superior en desktop) y PanelLayout (sidebar / menú desplegable)
├── pages/        login, registro, vecino/, tecnico/, admin/
├── types/        tipos de los DTO del backend
└── utils/        formato de fechas, prioridades, colores; hooks de carga y media query
```

## Pantallas

| Rol            | Ruta                           | Pantalla                                   |
|----------------|--------------------------------|--------------------------------------------|
| Todos          | `/login`, `/registro`          | Ingreso con DNI y contraseña / alta de vecino |
| Todos          | `/recuperar`, `/restablecer`   | Pedir el link y elegir una contraseña nueva |
| Vecino         | `/vecino/mapa`                 | Mapa de luminarias con semáforo            |
| Vecino         | `/vecino/reclamo/nuevo/:id`    | Crear reclamo en dos pasos: problema y detalle con fotos |
| Vecino         | `/vecino/reclamo/confirmacion` | Número de seguimiento y tiempo estimado    |
| Vecino         | `/vecino/reclamos`             | Consulta de estado / mis reclamos          |
| Técnico        | `/tecnico/hoja-de-ruta`        | Hoja de ruta del día                       |
| Técnico        | `/tecnico/reclamo/:id`         | Detalle + diagnóstico, escalar/reagendar, respuesta de EDEA |
| Administrador  | `/admin/mapa`                  | Mapa de gestión con detalle e historial    |
| Administrador  | `/admin/reclamos`              | Listado de reclamos con filtros, vencidos y sin atender |
| Administrador  | `/admin/reclamos/:id`          | Detalle con fotos e historial; rechazar, cerrar, devolver, reasignar y respuesta de EDEA |
| Administrador  | `/admin/hojas-de-ruta`         | Listado de hojas de ruta por fecha y cuadrilla |
| Administrador  | `/admin/hojas-de-ruta/:id`     | Detalle de una hoja con sus reclamos       |
| Administrador  | `/admin/hojas-de-ruta/nueva`   | Armado de hoja de ruta y reclamos en espera de EDEA |
| Administrador  | `/admin/stock`                 | Gestión de stock                           |
| Administrador  | `/admin/dashboard`             | Dashboard de reportes                      |
| Administrador  | `/admin/usuarios`              | ABM de usuarios y asignación a cuadrilla   |

## Limitaciones conocidas (dependen del backend)

- Las fotos de un reclamo se ven en los paneles del técnico y del administrador; el vecino no tiene pantalla todavía.
- `Material` no tiene código, unidad ni stock mínimo; el estado "bajo" se calcula con un umbral fijo
  (5 unidades) en `pages/admin/Stock.tsx`.
- `POST /api/hoja-ruta-reclamos/batch` persiste correctamente pero su respuesta falla al serializar la
  geometría de la luminaria. El frontend ya no lo usa; los e2e, sí, para armar hojas con fecha pasada.
