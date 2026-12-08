# Arquitectura del sistema — Macsa Tickets

Guía de referencia para entender, mantener y extender el sistema de tickets de
soporte técnico de Grupo Macsa.

> Este documento se mantiene en los dos repositorios:
> `ProyectoGrupoMacsa/docs/ARQUITECTURA.md` y `ApiGrupoMacsa/docs/ARQUITECTURA.md`.
> Si cambias uno, actualiza el otro.

---

## Índice

1. [Panorama general](#1-panorama-general)
2. [Repositorios](#2-repositorios)
3. [Base de datos](#3-base-de-datos)
4. [API](#4-api)
5. [Aplicación Flutter](#5-aplicación-flutter)
6. [Flujo completo de una petición](#6-flujo-completo-de-una-petición)
7. [Entornos y ejecución](#7-entornos-y-ejecución)
8. [Recetas de desarrollo](#8-recetas-de-desarrollo)
9. [Reglas de negocio y convenciones](#9-reglas-de-negocio-y-convenciones)
10. [Pruebas y calidad](#10-pruebas-y-calidad)
11. [Despliegue](#11-despliegue)
12. [Ruta de aprendizaje](#12-ruta-de-aprendizaje)
13. [Trampas conocidas](#13-trampas-conocidas)
14. [Glosario](#14-glosario)
15. [Orden de lectura del código](#15-orden-de-lectura-del-código)

---

## 1. Panorama general

El sistema tiene tres piezas que se comunican en cadena:

```
┌──────────────────────────────────────────────┐
│  APP FLUTTER (Dart)                          │
│  Web (Edge/Chrome) y Android                 │
│  ProyectoGrupoMacsa                          │
└────────────────┬─────────────────────────────┘
                 │ HTTP/JSON + JWT (Dio)
                 │ WebSocket (Socket.io)
┌────────────────▼─────────────────────────────┐
│  API (Node.js + TypeScript + Express)        │
│  ApiGrupoMacsa  ·  puerto 3000               │
│  Sirve también /uploads y /apk               │
└────────────────┬─────────────────────────────┘
                 │ Protocolo TDS (paquete mssql)
┌────────────────▼─────────────────────────────┐
│  SQL SERVER — DB_MACSA_TICKETS               │
│  Tablas, triggers, vistas, kardex            │
└──────────────────────────────────────────────┘
```

Principios del diseño:

- La app **nunca** accede a SQL Server: solo habla con la API.
- La API es la única que conoce las credenciales de la base.
- La base de datos **también** hace cumplir las reglas de negocio (triggers),
  como defensa en profundidad.
- El historial del ticket (kardex) es inmutable: solo se agregan filas.
- Toda entrada se valida con Zod antes de llegar a SQL.

---

## 2. Repositorios

| Repositorio | Contenido | Ruta local |
| --- | --- | --- |
| `ProyectoGrupoMacsa` | App Flutter, documentación y guía de despliegue | `C:\Users\mayte\Documents\ProyectoGrupoMacsa` |
| `ApiGrupoMacsa` | API Node/TypeScript, scripts SQL y APK publicado | `C:\Users\mayte\Documents\ApiGrupoMacsa` |

Rama principal: `main`. Commits en español.

---

## 3. Base de datos

Motor: **SQL Server 2019+**. Base: `DB_MACSA_TICKETS`, en 3FN.

### 3.1 Tablas

| Tabla | Propósito | Claves y restricciones relevantes |
| --- | --- | --- |
| `Roles` | Catálogo de roles | `nombre_rol` único: `ADMIN_IT`, `TECNICO_IT`, `SOLICITANTE` |
| `Departamentos` | Áreas de la empresa | `nombre_departamento` único |
| `Usuarios` | Cuentas del sistema | `usuario` único, `password_hash` (bcrypt), FK a rol, departamento y empleado (`id_empleado`) |
| `Empleados` | Maestro de personal | `nombre`, `puesto`, `area_centro_costo`; `es_personal_it` distingue al equipo de IT; `activo` para baja lógica |
| `Equipos` | Activos de TI | `codigo_activo` único, FK a departamento, `CHECK` de estado operativo, FK a empleado responsable y snapshot `area_centro_costo_responsable` |
| `CategoriasProblema` | Clasificación de fallas | `nombre_categoria` único |
| `SecuenciasTicket` | Contador de folios por año | PK `anio`, `ultimo_consecutivo` |
| `Tickets` | Entidad central | FKs a solicitante, técnico, equipo, categoría y empleado; snapshot `id_empleado` + `area_centro_costo`; `CHECK` de prioridad, estado y fechas; `ROWVERSION` |
| `TicketAdjuntos` | Metadatos de imágenes | FK a ticket; `CHECK` de tamaño > 0 |
| `HistorialTickets` | Kardex inmutable | FK a ticket y usuario; solo `INSERT` |
| `AuditoriaAcciones` | Auditoría global de acciones y eliminaciones | Sin FK a las entidades auditadas; snapshots de actor/rol y `resumen_datos` JSON; solo `INSERT` |
| `EncuestasFinalizacion` | Satisfacción del solicitante | `id_ticket` único; `CHECK` nivel 1–5 |

Relaciones:

- `Usuarios` N:1 `Roles` y N:1 `Departamentos`; N:1 opcional `Empleados`
  (`id_empleado`, trazabilidad de la persona originaria de la cuenta).
- `Empleados` 1:1 opcional `Usuarios`.
- `Tickets` N:1 `Usuarios` (solicitante), N:1 `Usuarios` (técnico, opcional),
  N:1 `Equipos`, N:1 `CategoriasProblema`; N:1 opcional `Empleados`
  (`id_empleado` del solicitante, con snapshot de `area_centro_costo`).
- `Equipos` N:1 opcional `Empleados` (`id_empleado_responsable`, con snapshot
  de `area_centro_costo_responsable`).
- `Tickets` 1:N `TicketAdjuntos` y 1:N `HistorialTickets`.
- `Tickets` 1:1 `EncuestasFinalizacion`.

### 3.2 Campos principales de `Tickets`

| Campo | Tipo | Nota |
| --- | --- | --- |
| `id_ticket` | `INT IDENTITY` | PK |
| `codigo_ticket` | `NVARCHAR(20)` | Folio `TCK-YYYY-####`, generado por trigger |
| `id_solicitante` | `INT` | Obligatorio |
| `id_tecnico_asignado` | `INT` | Obligatorio desde `ASIGNADO`; debe ser `TECNICO_IT` activo y de IT |
| `id_equipo`, `id_categoria` | `INT` | Obligatorios |
| `id_empleado` | `INT` | Empleado originario del solicitante (nullable para cuentas históricas) |
| `area_centro_costo` | `NVARCHAR(100)` | Snapshot del centro de costo al crear el ticket |
| `asunto`, `descripcion_problema`, `como_ocurrio` | `NVARCHAR` | Texto del ticket |
| `prioridad` | `NVARCHAR(20)` | `BAJA`, `MEDIA`, `ALTA`, `CRITICA` |
| `estado` | `NVARCHAR(20)` | Ver máquina de estados |
| `fecha_creacion`, `fecha_asignacion`, `fecha_resolucion`, `fecha_cierre` | `DATETIME2(0)` | Coherencia validada por `CHECK` |
| `fecha_actualizacion` | `DATETIME2(0)` | Se actualiza en cada cambio |
| `row_version` | `ROWVERSION` | Control de concurrencia |

### 3.3 Máquina de estados

```
ABIERTO ──► ASIGNADO ──► EN_PROCESO ──► RESUELTO ──► CERRADO
   │            │             │
   │            └──► ABIERTO  └──► CANCELADO
   └──► EN_PROCESO
   └──► CANCELADO
```

Definida en dos lugares que deben coincidir:

- `ApiGrupoMacsa/src/constants/ticket-status.ts` (`STATUS_TRANSITIONS`).
- `ApiGrupoMacsa/database/02_triggers.sql` (`TR_Tickets_ValidarTransicion`).

Reglas adicionales:

- `CERRADO` solo se alcanza respondiendo la encuesta.
- `CANCELADO` es final.
- Un ticket no se elimina físicamente.

### 3.4 Triggers

| Trigger | Efecto |
| --- | --- |
| `TR_Tickets_GenerarCodigo` | Genera el folio consecutivo por año de forma segura ante concurrencia |
| `TR_Tickets_ValidarTransicion` | Rechaza transiciones no permitidas y exige técnico en estados intermedios |
| `TR_Tickets_ValidarTecnico` | Solo permite asignar usuarios con rol `TECNICO_IT`, activos y del equipo de IT |
| `TR_Tickets_NoEliminar` | `INSTEAD OF DELETE`: prohíbe borrar tickets |
| `TR_Tickets_TrazabilidadEmpleado` | Congela `id_empleado` y `area_centro_costo` del solicitante al crear/cambiar solicitante |
| `TR_Equipos_TrazabilidadEmpleado` | Congela `area_centro_costo_responsable` al asignar/cambiar `id_empleado_responsable` |
| `TR_HistorialTickets_Inmutable` | `INSTEAD OF UPDATE, DELETE`: prohíbe alterar el kardex |
| `TR_Encuestas_Validar` | Solo el solicitante, y solo sobre un ticket `RESUELTO` |
| `TR_Usuarios_ValidarEmpleadoIT` | Impide vincular empleados inactivos y roles IT a personal no IT |

Errores lanzados: `50010` transición inválida, `50011` falta técnico,
`50012` borrado de ticket, `50013` kardex inmutable, `50014` encuesta inválida,
`50015` técnico sin rol/equipo de IT o inactivo, `50016` empleado inactivo vinculado,
`50017` rol IT asignado a personal no IT.

### 3.5 Vistas de reportes

| Vista | Contenido |
| --- | --- |
| `vw_TicketsDetalle` | Ticket con solicitante, técnico, equipo, categoría, empleado/centro de costo del solicitante y responsable del equipo |
| `vw_TicketsPorEstado` | Conteo por estado |
| `vw_TopEquiposFallas` | Equipos con más tickets |
| `vw_TopSolicitantes` | Usuarios que más reportan |
| `vw_TiemposResolucion` | Tiempo promedio de resolución |
| `vw_SatisfaccionResumen` | Promedios de encuestas |
| `vw_TicketsTendencia` | Tendencia por fecha |
| `vw_TrazabilidadEmpleados` | Empleado → cuenta → rol → tickets asignados |

### 3.6 Scripts

| Archivo | Contenido | ¿Se ejecuta en `db:setup`? |
| --- | --- | --- |
| `00_drop.sql` | Elimina la base completa | Solo con `db:reset` |
| `01_schema.sql` | Tablas, FKs, `CHECK`, índices | Sí |
| `02_triggers.sql` | Reglas y auditoría | Sí |
| `03_seed.sql` | Roles, departamentos, categorías, equipos demo | Sí |
| `04_views.sql` | Vistas; `vw_TicketsDetalle` usa la definición con trazabilidad si las columnas ya existen | Sí |
| `05_login.sql` | Login SQL de la aplicación | Sí |
| `06_actualizacion_catalogos.sql` | Ajustes de catálogos | Sí |
| `07_departamentos_equipos_finales.sql` | Departamentos y equipos finales | Sí |
| `08_notificaciones.sql` | Notificaciones | Sí |
| `10_empleados.sql` | Maestro de empleados, FK, triggers y vistas de trazabilidad; recrea `vw_TicketsDetalle` con la definición definitiva | Sí |
| `11_catalogos.sql` | Catálogos de estados, prioridades, categorías de equipo y estados operativos; agrega `es_administracion` y FKs por código | Sí |
| `12_auditoria.sql` | `AuditoriaAcciones`, índices de consulta y trigger de inmutabilidad | Sí |

```powershell
cd C:\Users\mayte\Documents\ApiGrupoMacsa
npm run db:setup     # crea o actualiza sin borrar datos
npm run seed:users   # usuarios demo con contraseñas aleatorias bcrypt
npm run db:reset     # [ Atencion ] elimina y recrea todo
```

### 3.7 Conocimientos clave de esta capa

Joins, transacciones (`BEGIN TRAN` / `COMMIT` / `ROLLBACK`), `THROW`,
triggers `AFTER` e `INSTEAD OF`, índices y planes de ejecución, `ROWVERSION`,
respaldos y restauración.

---

## 4. API

Stack: **Node.js 20+, TypeScript, Express, Zod, mssql, bcryptjs, jsonwebtoken,
Multer, Socket.io, Pino, Swagger, Vitest**.

### 4.1 Estructura

```
src/
├── app.ts                  # Express: CORS, JSON, estáticos, rutas, Swagger
├── server.ts               # Servidor HTTP, Socket.io, apagado ordenado
├── config/
│   ├── environment.ts      # Validación del .env con Zod
│   ├── database.ts         # Pool mssql, query/queryOne/healthCheck
│   └── swagger.ts
├── middlewares/
│   ├── auth.middleware.ts  # JWT y autorización por rol
│   ├── validate.middleware.ts
│   ├── upload.middleware.ts
│   ├── error.middleware.ts
│   └── rate-limit.middleware.ts
├── modules/<dominio>/
│   ├── *.routes.ts         # URLs y middlewares
│   ├── *.controller.ts     # Traduce HTTP
│   ├── *.service.ts        # Reglas de negocio y SQL
│   └── *.dto.ts            # Esquemas Zod
├── sockets/                # Socket.io autenticado, salas por usuario y rol
├── shared/                 # errores, logger, paginación, asyncHandler
├── scripts/                # db-setup, seed-users
└── constants/              # roles y estados
```

Módulos: `auth`, `users`, `empleados`, `catalogs`, `assets`, `tickets`, `survey`,
`reports`, `notifications`.

### 4.2 Ciclo de una petición

```
Petición HTTP
  → middlewares globales (CORS, JSON, estáticos, rate limit)
  → authenticate       ¿token válido?
  → authorize          ¿rol permitido?
  → validate           ¿body/params/query cumplen Zod?
  → controller         traduce HTTP a llamadas del service
  → service            reglas de negocio + SQL (transacciones)
  → SQL Server
  → respuesta JSON uniforme
  → Socket.io (si el caso lo requiere)
```

### 4.3 Endpoints

| Prefijo | Función |
| --- | --- |
| `GET /api/health` | Estado de la API y de la base |
| `/api/docs` | Swagger interactivo |
| `/api/auth` | Login, perfil, cambio de contraseña |
| `/api/usuarios` | Gestión de usuarios (acepta `id_empleado`); `/technicians` solo del equipo de IT |
| `/api/empleados` | Maestro de personal y catálogo para alta de usuarios |
| `/api/departamentos` | Catálogo de departamentos |
| `/api/categorias` | Catálogo de categorías |
| `/api/equipos` | Activos de TI; permite `id_empleado_responsable` y expone su centro de costo |
| `/api/tickets` | Listar, crear, detalle, asignar (solo IT), cambiar estado, notas, adjuntos; expone trazabilidad del empleado |
| `/api/encuestas` | Encuesta de cierre |
| `/api/reportes` | Dashboard, estadísticas, centro de costo y trazabilidad de empleados en CSV |

Ejemplos de `tickets`:

```
GET    /api/tickets
GET    /api/tickets/resumen
GET    /api/tickets/:id
POST   /api/tickets                 (multipart: datos + imagen opcional)
PATCH  /api/tickets/:id/asignar     (solo ADMIN_IT)
PATCH  /api/tickets/:id/estado
POST   /api/tickets/:id/notas
POST   /api/tickets/:id/adjuntos    (multipart)
```

### 4.4 Seguridad

| Medida | Implementación |
| --- | --- |
| Contraseñas | bcrypt (`bcryptjs`), nunca en texto plano |
| Sesión | JWT firmado con `JWT_SECRET`, expiración `JWT_EXPIRES_IN` (8 h) |
| Autorización | `authorize(ROLES...)` por ruta |
| Validación | Zod en body, params y query |
| Inyección SQL | Consultas parametrizadas de `mssql` |
| CORS | `CORS_ORIGINS` (lista separada por comas o `*` en desarrollo) |
| Fuerza bruta | Rate limit en rutas sensibles |
| Archivos | Máximo `MAX_UPLOAD_MB` (5), solo JPG/PNG/WEBP |
| Cabeceras | Helmet |
| Logs | Pino, con redacción de tokens y contraseñas |

### 4.5 Tiempo real

`src/sockets/socket.server.ts` valida el JWT en el handshake y une al usuario a:

- `user:<id_usuario>` → eventos personales.
- `role:<rol>` → eventos por rol (por ejemplo, avisar a todos los `ADMIN_IT`).

### 4.6 Archivos y estáticos

- Evidencias: `uploads/tickets/<año>/<mes>/<uuid>.<ext>`.
- URL pública: `/uploads/...` (la app reescribe el host con su propio `baseUrl`).
- APK: `apk/` servido en `/apk/...`.
- Las rutas se resuelven con `process.cwd()`: **la API debe arrancarse desde su
  carpeta raíz** (importante con pm2: fijar `cwd`).

### 4.7 Variables de entorno

| Variable | Uso |
| --- | --- |
| `NODE_ENV` | `development` / `production` |
| `PORT` | Puerto HTTP (3000) |
| `API_PREFIX` | Prefijo de rutas (`/api`) |
| `CORS_ORIGINS` | Orígenes permitidos |
| `PUBLIC_BASE_URL` | URL pública para Swagger y adjuntos |
| `DB_SERVER`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Conexión SQL Server |
| `DB_ENCRYPT`, `DB_TRUST_SERVER_CERTIFICATE` | Opciones TLS |
| `DB_POOL_MAX`, `DB_POOL_MIN` | Pool de conexiones |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Firma y vigencia del token |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | Evidencias |
| `LOG_LEVEL` | Nivel de Pino |

---

## 5. Aplicación Flutter

Stack: **Flutter, Dart, Riverpod 3, go_router 16, Dio 5, Socket.io Client 3,
flutter_secure_storage, image_picker, cached_network_image, fl_chart**.

### 5.1 Dart: lo mínimo indispensable

| Concepto | Idea |
| --- | --- |
| Tipado estático | Toda variable tiene tipo |
| Null safety | `String` no admite null; `String?` sí; operadores `?.`, `??`, `!` |
| `final` / `const` | Inmutabilidad en ejecución / en compilación |
| Clases | `class Ticket { final int id; ... }` |
| Parámetros nombrados | `Ticket({required this.id})` |
| `Future<T>` | Valor que llegará después (red, disco) |
| `async` / `await` | Escribir asincronía de forma secuencial |
| `Stream<T>` | Secuencia de eventos (Socket.io) |
| `List`, `Map`, `Set` | Colecciones |
| Módulos | Cada archivo es un `import` |

### 5.2 Widgets

La interfaz es un árbol de widgets. `build()` describe la pantalla; Flutter
reconstruye solo lo necesario cuando cambia el estado.

- `StatelessWidget`: sin estado propio.
- `StatefulWidget`: con estado y `setState()`.
- Comunes: `Scaffold`, `Column`, `Row`, `Container`, `Padding`, `ListView`,
  `TextField`, `ElevatedButton`, `Card`, `Image`.

### 5.3 Estado con Riverpod

- `ProviderScope` en `main.dart` contiene todos los providers.
- `ref.watch(p)` escucha cambios y reconstruye.
- `ref.read(p.notifier).accion()` ejecuta acciones.
- `Notifier<T>` mantiene un `state` inmutable que se reemplaza con `state = ...`.
- `copyWith` se usa para crear un estado nuevo a partir del anterior.

Providers principales:

| Provider | Estado |
| --- | --- |
| `authProvider` | Sesión, usuario, token, errores |
| `ticketsProvider` | Lista, paginación y detalle de tickets |
| `ticketFilterProvider` | Filtros de la lista |
| `reportsProvider` | Dashboard y reportes |
| `assetsProvider` | Equipos |
| `surveyProvider` | Encuesta |

### 5.4 Navegación con go_router

`lib/core/router/app_router.dart`:

- Rutas: `/splash`, `/login`, `/tickets`, `/tickets/:id`, `/tickets/nuevo`,
  `/encuestas/:id`, `/dashboard`, `/reportes`, `/equipos`, `/perfil`.
- `redirect`: guarda de autenticación y de rol.
- `StatefulShellRoute.indexedStack`: barra inferior con estado por pestaña.

### 5.5 Arquitectura por capas

```
lib/
├── main.dart                # runApp + ProviderScope
├── app.dart                 # MaterialApp.router, tema, localización
├── core/                    # Compartido entre features
│   ├── config/              # URL de API, timeouts, versión
│   ├── network/             # Dio, ApiClient, ApiException
│   ├── providers/           # Dio + JWT + storage + socket
│   ├── router/              # Rutas, guardas, shell
│   ├── sockets/             # Socket.io
│   ├── storage/             # Token seguro
│   ├── theme/, widgets/, utils/, models/
└── features/<dominio>/
    ├── domain/              # Entidades y contratos (Dart puro)
    ├── data/                # Implementación HTTP y modelos JSON
    └── presentation/        # Páginas, widgets y providers
```

Regla de dependencias:

```
presentation → domain ← data
```

- `domain` no importa Flutter ni Dio.
- `data` implementa las interfaces de `domain`.
- `presentation` depende de las interfaces, no de la implementación.

Features: `auth`, `tickets`, `survey`, `assets`, `reports`, `users`,
`employees`, `notifications`.

### 5.6 Red y sesión

- `core/providers/core_providers.dart` crea `Dio` con `baseUrl`,
  timeouts e interceptor que añade `Authorization: Bearer <token>`.
- `TokenStorage` guarda el token en `flutter_secure_storage`.
- `ApiClient` envuelve GET/POST/PATCH/DELETE y las subidas multipart.
- `ApiClient.resolveMediaUrl` reemplaza el host de `/uploads/...` por el
  `baseUrl` de la app (necesario en Android).

### 5.7 Configuración de la URL

`lib/core/config/app_config.dart`:

```dart
static const String _override = String.fromEnvironment('API_URL');

static String get baseUrl {
  if (_override.isEmpty) {
    throw StateError('Falta API_URL');
  }
  return _override.replaceAll(RegExp(r'/+$'), '');
}
```

- No existen URLs por defecto: toda ejecución o compilación debe pasar
  `--dart-define=API_URL=http://<IP_SERVIDOR>:3000`.
- En emulador Android puede usar el alias estándar del host (`<HOST_EMULADOR>`)
  como valor del define; en teléfono físico use la IP de la planta.

---

## 6. Flujo completo de una petición

Ejemplo: el solicitante crea un ticket con foto.

1. `CreateTicketPage` recoge datos y la imagen.
2. El provider llama a `TicketsRepository.create(...)`.
3. `TicketsRepositoryImpl` delega en `TicketsRemoteDataSource`.
4. `ApiClient` envía `POST /api/tickets` como `multipart/form-data` con el JWT.
5. La API ejecuta `authenticate` → `uploadTicketImage` → `validate` → controller.
6. `tickets.service` abre una transacción:
   - inserta el ticket (el trigger genera el folio),
   - inserta la primera entrada del kardex,
   - confirma con `COMMIT`.
7. La API responde JSON con el ticket creado.
8. Socket.io emite el evento a `role:ADMIN_IT`.
9. La app que creó el ticket refresca la lista; las demás sesiones reciben el
   evento y también se actualizan.

---

## 7. Entornos y ejecución

### 7.1 API

```powershell
cd C:\Users\mayte\Documents\ApiGrupoMacsa
npm install
npm run db:setup
npm run seed:users
npm run dev          # desarrollo con recarga
npm run build        # compila a dist/
npm start            # producción local
```

### 7.2 Flutter

```powershell
cd C:\Users\mayte\Documents\ProyectoGrupoMacsa
flutter pub get
flutter analyze
flutter test
flutter run -d edge
flutter run -d <id-telefono> --dart-define=API_URL=http://<ip>:3000
flutter build web --release --dart-define=API_URL=http://<ip>:3000
flutter build apk --release --dart-define=API_URL=http://<ip>:3000
```

### 7.3 Depuración USB (Android)

1. Activar opciones de desarrollador (7 toques en "Número de compilación").
2. Activar **Depuración USB**. En Xiaomi: también "Depuración USB (seguridad)"
   e "Instalar vía USB".
3. Conectar el cable y aceptar el diálogo RSA ("Permitir siempre").
4. Verificar:

```powershell
adb devices          # debe decir "device", no "unauthorized"
flutter devices
```

Alternativa sin depender de la red Wi-Fi:

```powershell
adb reverse tcp:3000 tcp:3000
flutter run -d <id> --dart-define=API_URL=http://localhost:3000
```

### 7.4 Usuarios demo

| Usuario | Contraseña | Rol |
| --- | --- | --- |
| `admin` | Aleatoria, impresa una sola vez por `seed:users` | `ADMIN_IT` |
| `tecnico1`, `tecnico2` | Aleatoria, impresa una sola vez por `seed:users` | `TECNICO_IT` |
| `solicitante1`–`solicitante3` | Aleatoria, impresa una sola vez por `seed:users` | `SOLICITANTE` |

`seed:users` está deshabilitado con `NODE_ENV=production` y no reemplaza
contraseñas de cuentas ya existentes. Guarde las credenciales generadas en un
gestor seguro.

---

## 8. Recetas de desarrollo

### 8.1 Agregar un campo a `Tickets`

1. Crear `database/06_<descripcion>.sql` con `ALTER TABLE`.
2. Aplicarlo en local y en el servidor.
3. API: agregar el campo en `tickets.dto.ts`, en el `INSERT`/`SELECT` de
   `tickets.service.ts` y en los tipos de respuesta.
4. Flutter: agregar en `domain/entities/ticket.dart`.
5. Flutter: mapear en `data/models/ticket_models.dart`.
6. UI: mostrarlo en `presentation/`.
7. Ejecutar `npm run typecheck` y `flutter analyze`.

### 8.2 Agregar un endpoint

1. Crear o ampliar `<modulo>.dto.ts` con el esquema Zod.
2. Agregar la ruta en `<modulo>.routes.ts` con `authenticate`, `authorize`,
   `validate`.
3. Implementar `<modulo>.controller.ts`.
4. Implementar la lógica y el SQL en `<modulo>.service.ts`.
5. Documentar en Swagger.
6. Probar con `curl` o Swagger.

### 8.3 Agregar una pantalla en Flutter

1. Crear el archivo en `features/<x>/presentation/pages/`.
2. Registrar la ruta en `core/router/app_router.dart`.
3. Crear el provider en `presentation/providers/`.
4. Consumir el provider con `ref.watch` / `ref.read`.
5. Si hay datos nuevos, crear entidad en `domain` y datasource en `data`.

### 8.4 Cambiar la máquina de estados

1. Actualizar `src/constants/ticket-status.ts`.
2. Actualizar `TR_Tickets_ValidarTransicion` en `02_triggers.sql`.
3. Actualizar la UI que muestre las acciones disponibles.
4. Probar el flujo completo de punta a punta.

---

## 9. Reglas de negocio y convenciones

| Regla | Detalle |
| --- | --- |
| Roles | `ADMIN_IT`, `TECNICO_IT`, `SOLICITANTE` |
| Asignación | Solo `ADMIN_IT` |
| Avance técnico | Solo el técnico asignado mueve `EN_PROCESO` / `RESUELTO` |
| Cancelación | El solicitante solo en `ABIERTO` / `ASIGNADO` |
| Cierre | Solo respondiendo la encuesta |
| Kardex | Inmutable; solo `INSERT` |
| Tickets | No se eliminan; se cancelan |
| Adjuntos | JPG/PNG/WEBP, máximo 5 MB |
| Nombres | Tablas y columnas en español, `snake_case` |
| Commits | En español, descriptivos |
| Trazabilidad | Toda cuenta nueva nace de un `Empleados` activo (`id_empleado`) |
| Equipo de IT | Solo `es_personal_it = 1` puede ser `ADMIN_IT` / `TECNICO_IT` y recibir tickets |
| Bajas | Los empleados se desactivan (baja lógica); nunca se eliminan |
| Secretos | `.env` y keystore fuera de Git |

---

## 10. Pruebas y calidad

| Proyecto | Comando | Qué valida |
| --- | --- | --- |
| API | `npm run typecheck` | Tipos de TypeScript |
| API | `npm test` | Pruebas con Vitest |
| Flutter | `flutter analyze` | Errores y advertencias de Dart |
| Flutter | `flutter test` | Pruebas unitarias y de widgets |

Antes de cada commit: `typecheck` + `analyze` + pruebas.

---

## 11. Despliegue

Resumen (detalle completo en `DEPLOY.md`):

1. SQL Server con autenticación mixta y puerto 1433.
2. `npm ci`, `.env` de producción, `npm run db:setup` y `npm run seed:users`.
3. `npm run build` y ejecución con el gestor de procesos de la empresa
   (**pm2**): `dist/server.js`, 1 instancia, `cwd` en la raíz del API.
4. Firewall: puerto 3000.
5. Flutter web compilado con `--dart-define=API_URL=http://<servidor>:3000`
   y publicado en IIS.
6. APK compilado con la misma URL, firmado con keystore de release.
7. Respaldos de la base y de `uploads\tickets`.

---

## 12. Ruta de aprendizaje

| Fase | Tema | Objetivo |
| --- | --- | --- |
| 1 | Dart | Leer y escribir código sin ayuda |
| 2 | Widgets y layout | Construir pantallas |
| 3 | Riverpod | Manejar estado y asincronía |
| 4 | go_router | Navegación y guardas |
| 5 | TypeScript + Express | Entender y extender la API |
| 6 | SQL Server avanzado | Índices, transacciones, triggers |
| 7 | Seguridad y despliegue | JWT, CORS, IIS, pm2, respaldos |

Recursos recomendados:

- Dart: *A tour of the Dart language*.
- Flutter: codelab oficial y documentación de widgets.
- Riverpod: `riverpod.dev` (Notifier).
- go_router: documentación en pub.dev.
- TypeScript: *TypeScript Handbook*.
- Express: guía oficial.
- SQL Server: Microsoft Learn.

---

## 13. Trampas conocidas

| Trampa | Detalle |
| --- | --- |
| `<HOST_EMULADOR>` | Solo sirve en el emulador Android |
| `process.cwd()` | `uploads/` y `apk/` dependen del directorio de arranque |
| pm2 cluster | Socket.io en memoria exige 1 instancia o adaptador Redis |
| CORS `*` | Válido en desarrollo; restringir en producción |
| Token 8 h | La app debe manejar la expiración |
| Firma debug | No distribuir APK con clave de depuración |
| `versionCode` | Incrementar en cada release |
| Kardex | Nunca `UPDATE`/`DELETE` sobre `HistorialTickets` |
| Scripts SQL | Ejecutar con `QUOTED_IDENTIFIER ON` (`db:setup` lo hace) |
| Respaldos | Base y `uploads` son dos respaldos separados |
| `UNAUTHORIZED` en adb | Aceptar el diálogo RSA en el teléfono |

---

## 14. Glosario

| Término | Significado |
| --- | --- |
| **API** | Interfaz que expone la lógica del servidor por HTTP |
| **Endpoint** | Ruta concreta de la API (`POST /api/tickets`) |
| **DTO** | Objeto de transferencia de datos; aquí, esquemas Zod |
| **JWT** | Token firmado que identifica al usuario |
| **CORS** | Regla del navegador sobre qué orígenes pueden llamar a la API |
| **Kardex** | Historial inmutable de acciones del ticket |
| **Trigger** | Código SQL que se ejecuta automáticamente ante un cambio |
| **Vista** | Consulta SQL guardada que se usa como tabla |
| **Provider** | Fuente de estado en Riverpod |
| **Widget** | Elemento de la interfaz en Flutter |
| **APK** | Paquete instalable de Android |
| **pm2** | Gestor de procesos de Node.js |
| **NSSM** | Utilidad que convierte un programa en servicio de Windows |

---

## 15. Orden de lectura del código

1. `ApiGrupoMacsa/database/01_schema.sql`
2. `ApiGrupoMacsa/database/02_triggers.sql`
3. `ApiGrupoMacsa/src/constants/ticket-status.ts`
4. `ApiGrupoMacsa/src/modules/tickets/tickets.routes.ts`
5. `ApiGrupoMacsa/src/modules/tickets/tickets.service.ts`
6. `ApiGrupoMacsa/src/middlewares/auth.middleware.ts`
7. `ProyectoGrupoMacsa/lib/main.dart`
8. `ProyectoGrupoMacsa/lib/app.dart`
9. `ProyectoGrupoMacsa/lib/core/router/app_router.dart`
10. `ProyectoGrupoMacsa/lib/features/tickets/domain/entities/ticket.dart`
11. `ProyectoGrupoMacsa/lib/features/tickets/data/datasources/tickets_remote_datasource.dart`
12. `ProyectoGrupoMacsa/lib/features/tickets/presentation/providers/tickets_provider.dart`
13. `ProyectoGrupoMacsa/lib/features/tickets/presentation/pages/tickets_page.dart`

---

## 16. Configuración actual sin literales fijos

### 16.1 URL base de Flutter

`lib/core/config/app_config.dart` solo acepta `API_URL` desde `--dart-define`;
no hay fallback a `localhost` ni al alias del emulador. Ejemplo:

```powershell
flutter run -d <device-id> --dart-define=API_URL=http://<IP_SERVIDOR>:3000
flutter build apk --release --dart-define=API_URL=http://<IP_SERVIDOR>:3000
```

La misma URL alimenta `Dio`, Socket.io y la resolución de evidencias.

### 16.2 Catálogo operativo

`GET /api/catalogos/tickets` devuelve, desde SQL Server, estados, prioridades,
categorías de equipo, estados operativos y roles. Flutter lo consume mediante
`core/providers/catalogs_provider.dart` (`ticketCatalogProvider`); por eso los
selectores, badges y exportadores ya no contienen listas fijas. Los `CHECK` de
SQL se conservan como defensa.

`Departamentos.es_administracion` permite identificar Administración por id,
sin comparar texto.

### 16.3 Cámara y galería

`core/services/photo_picker_service.dart` centraliza `ImageSource.camera`,
`ImageSource.gallery`, compresión (`imageQuality: 80`, `maxWidth: 1280`) y
mensajes operativos. En Web solo se ofrece galería/archivo (`kIsWeb`); en
Android/iOS se ofrecen ambas opciones.

Android: `android/app/src/main/AndroidManifest.xml` declara `CAMERA` y permisos
de lectura de imágenes/almacenamiento según la versión. Si se genera el
proyecto iOS, `ios/Runner/Info.plist` debe incluir `NSCameraUsageDescription`,
`NSPhotoLibraryUsageDescription` y `NSMicrophoneUsageDescription`.

### 16.4 Variables de entorno de la API

Además de las ya documentadas:

| Variable | Uso |
| --- | --- |
| `HOST` | Dirección de escucha; por defecto `0.0.0.0` |
| `APK_FILE_NAME` | Nombre del APK publicado en `/apk/...` |
| `DB_APP_LOGIN_PASSWORD` | Contraseña inyectada en `05_login.sql`; sin ella se omite ese script |

`05_login.sql` contiene el marcador `${DB_APP_LOGIN_PASSWORD}` y Swagger usa
`********` como ejemplo de contraseña. `seed:users` genera contraseñas
aleatorias y se rechaza con `NODE_ENV=production`.