# Frontend — Sistema de Alumbrado Público (Lobería)

SPA en **React + TypeScript + Vite**, con Tailwind CSS, Leaflet (react-leaflet) para el mapa y Recharts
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
| `BACKEND_URL`    | Solo desarrollo: destino del proxy de `/api`                        | `http://localhost:8080` |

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
├── layouts/      VecinoLayout (barra inferior en mobile / superior en desktop) y PanelLayout (sidebar / menú desplegable)
├── pages/        login, registro, vecino/, tecnico/, admin/
├── types/        tipos de los DTO del backend
└── utils/        formato de fechas, prioridades, colores; hooks de carga y media query
```

## Pantallas

| Rol            | Ruta                           | Pantalla                                   |
|----------------|--------------------------------|--------------------------------------------|
| Todos          | `/login`, `/registro`          | Ingreso con DNI y contraseña / alta de vecino |
| Vecino         | `/vecino/mapa`                 | Mapa de luminarias con semáforo            |
| Vecino         | `/vecino/reclamo/nuevo/:id`    | Crear reclamo (tipificación)               |
| Vecino         | `/vecino/reclamo/confirmacion` | Número de seguimiento y tiempo estimado    |
| Vecino         | `/vecino/reclamos`             | Consulta de estado / mis reclamos          |
| Técnico        | `/tecnico/hoja-de-ruta`        | Hoja de ruta del día                       |
| Técnico        | `/tecnico/reclamo/:id`         | Detalle + diagnóstico, escalar/reagendar   |
| Administrador  | `/admin/mapa`                  | Mapa de gestión con detalle e historial    |
| Administrador  | `/admin/hojas-de-ruta/nueva`   | Armado de hoja de ruta                     |
| Administrador  | `/admin/stock`                 | Gestión de stock                           |
| Administrador  | `/admin/dashboard`             | Dashboard de reportes                      |

## Limitaciones conocidas (dependen del backend)

- El reclamo no admite foto: el backend no tiene endpoint de carga de archivos.
- `Material` no tiene código, unidad ni stock mínimo; el estado "bajo" se calcula con un umbral fijo
  (5 unidades) en `pages/admin/Stock.tsx`.
- `POST /api/hoja-ruta-reclamos/batch` persiste correctamente pero su respuesta falla al serializar la
  geometría de la luminaria; el frontend ignora ese cuerpo.
