# Sistema de Gestión y Mantenimiento de Alumbrado Público

Municipalidad de Lobería

Sistema web para centralizar la gestión de luminarias públicas, permitiendo a los vecinos reportar
fallas directamente sobre un mapa interactivo y a las cuadrillas técnicas y al área de administración
gestionar el ciclo completo de reclamos, reparaciones y stock de materiales.

> 📄 Requisitos funcionales completos: ver `RF-01` a `RF-21` en la especificación del proyecto.
> 🗺️ Estado de avance y próximos pasos: [`roadmap.md`](./roadmap.md)
> 🏗️ Diseño técnico del sistema: [`arquitectura.md`](./arquitectura.md)
> 🔌 Referencia de endpoints: [`API.MD`](docs/API.MD)

---

## ⚠️ Estado del proyecto

Este proyecto está **en desarrollo activo**. El backend tiene resueltos los CRUDs principales y la
carga geoespacial inicial, pero **todavía no tiene autenticación real** (todos los endpoints están
abiertos vía `permitAll()`) ni frontend. Antes de usar este sistema en producción, revisar la sección
"Próximos objetivos priorizados" de [`roadmap.md`](./roadmap.md).

---

## 🧱 Stack tecnológico

| Capa | Tecnología |
|------|-----------|
| Frontend | React + TypeScript + Tailwind CSS (Vite, SPA) — ver [`frontend/README.md`](./frontend/README.md) |
| Backend | Java + Spring Boot + Spring Data JPA + Spring Security (JWT) |
| Mapa | Leaflet + react-leaflet (OpenStreetMap) |
| Base de datos | PostgreSQL + extensión PostGIS |
| Migración de esquema | Flyway |
| Migración de datos QGIS | ogr2ogr |
| Notificaciones | Spring Boot Starter Mail y WhatsApp Cloud API *(apagadas por defecto)* — ver [`docs/NOTIFICACIONES.md`](docs/NOTIFICACIONES.md) |

---

## 📁 Estructura del repositorio

```
.
├── src/main/java/com/
│   ├── controller/     # Endpoints REST
│   ├── dto/             # Objetos de request/response
│   ├── entity/           # Entidades JPA
│   ├── repository/       # Interfaces Spring Data JPA
│   ├── service/           # Lógica de negocio
│   └── security/           # Configuración de Spring Security
├── src/main/resources/
│   └── db/migration/        # Scripts Flyway (V1__..., V2__..., etc.)
├── roadmap.md
├── arquitectura.md
├── api.md
└── README.md
```

---

## 🚀 Puesta en marcha (backend)

### Requisitos previos

- Java 21+
- Maven o el wrapper incluido (`./mvnw`)
- PostgreSQL 18+ con la extensión **PostGIS** disponible
- (Opcional) Postman u otro cliente REST para probar los endpoints

### 1. Base de datos

Crear la base y habilitar PostGIS:

```sql
CREATE DATABASE alumbrado_db;
\c alumbrado_db
CREATE EXTENSION IF NOT EXISTS postgis;
```

Flyway se encarga del resto del esquema (tablas, secuencias y datos semilla de `tipo_reclamo` y
`zona`) al levantar la aplicación por primera vez.

### 2. Configuración

El proyecto usa `application.properties`. Estructura esperada (con placeholders):

```properties
spring.application.name=backend-alumbrado

# Configuración de Base de Datos PostgreSQL
spring.datasource.url=jdbc:postgresql://localhost:5432/alumbrado_db
spring.datasource.username=${DB_USERNAME}
spring.datasource.password=${DB_PASSWORD}
spring.datasource.driver-class-name=org.postgresql.Driver

# JPA / Hibernate (Spring Boot 3 + PostGIS)
spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.show-sql=true

# Flyway para migraciones automáticas de BD
spring.flyway.enabled=true
spring.flyway.baseline-on-migrate=true
spring.flyway.locations=classpath:db/migration

# Configuración JWT (Clave con mínimo 32 caracteres aleatorios)
jwt.secret=${JWT_SECRET}
jwt.expiration=86400000
```

Para desarrollo local, `${DB_USERNAME}`/`${DB_PASSWORD}`/`${JWT_SECRET}` se resuelven con variables
de entorno o con un `application-local.properties` que **no se commitea**.

### 3. Levantar el backend

```bash
./mvnw spring-boot:run
```

La API queda disponible en `http://localhost:8080/api`. Ver [`API.MD`](docs/API.MD) para el detalle de
cada endpoint.

---

## 🔔 Notificaciones al vecino

Vienen apagadas: los avisos se escriben en el log y no se envía nada. Se activan por canal con
`NOTIFICACIONES_EMAIL_ENABLED` y `NOTIFICACIONES_WHATSAPP_ENABLED`, más las credenciales, siempre en variables
de entorno. La lista completa y los pasos para producción están en
[`docs/NOTIFICACIONES.md`](docs/NOTIFICACIONES.md).

---

## 🔑 Recuperación de contraseña

Desde el login, con el DNI: llega un link por mail que vence a los 30 minutos y sirve una sola vez. Necesita el mail
activado y `APP_FRONTEND_URL` con la dirección `https` del frontend. Detrás de Apache, y solo ahí, va además
`FORWARD_HEADERS_STRATEGY=native`.

En desarrollo no hace falta un servidor de mail: con `SPRING_PROFILES_ACTIVE=dev` el link aparece en el log. Ese perfil
no se usa nunca en producción. Detalle en
[`docs/NOTIFICACIONES.md`](docs/NOTIFICACIONES.md#recuperación-de-contraseña).

---

## 🗄️ Modelo de datos

Ver el detalle completo de entidades y relaciones en [`arquitectura.md`](./arquitectura.md#4-modelo-de-datos).
En resumen: `Usuario`, `Zona`, `Luminaria`, `TipoReclamo`, `Reclamo`, `Cuadrilla`,
`CuadrillaTecnico`, `HojaDeRuta`, `HojaDeRutaReclamo`, `Reparacion`, `ReparacionTecnico`,
`Material`, `ReparacionMaterial` y `MovimientoStock`.

---

## 🔐 Seguridad

Actualmente **no implementada** — todos los endpoints son públicos. El plan de trabajo (login con
DNI + contraseña, JWT, roles `VECINO`/`TECNICO`/`ADMINISTRADOR`) está detallado en la Fase 1 de
[`roadmap.md`](./roadmap.md#fase-1--backend-autenticación-y-roles-rf-01-a-rf-04) y en la sección de
seguridad de [`arquitectura.md`](./arquitectura.md#5-seguridad-estado-actual-y-objetivo).

---

## 🧭 Cómo contribuir / por dónde seguir

1. Revisar [`roadmap.md`](./roadmap.md) para ver qué fase está en curso.
2. Antes de agregar un endpoint nuevo, revisar [`API.MD`](docs/API.MD) para mantener las convenciones
   existentes (DTOs para recursos con mapeo geográfico o de negocio, entidad directa para recursos
   simples).
3. Cualquier cambio de modelo de datos debe ir acompañado de un script Flyway nuevo (`Vn__descripcion.sql`),
   nunca modificando uno ya aplicado.
4. Actualizar `roadmap.md` al cerrar una tarea, para mantener la trazabilidad con los RF.