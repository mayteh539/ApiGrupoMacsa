# API Macsa Tickets

API REST para el sistema de tickets de soporte tecnico de **Grupo Macsa**.
Construida con Node.js + TypeScript + Express 5 + SQL Server + Socket.io.

## Caracteristicas

- Autenticacion con JWT y contrasenas hasheadas con bcrypt.
- Roles: `ADMIN_IT`, `TECNICO_IT` y `SOLICITANTE` con permisos por endpoint.
- Ciclo de vida del ticket: `ABIERTO -> ASIGNADO -> EN_PROCESO -> RESUELTO -> CERRADO`
  (o `CANCELADO` segun reglas de rol/estado).
- Kardex inmutable (`HistorialTickets`): toda creacion, asignacion, cambio de estado,
  nota, adjunto y encuesta queda registrada.
- Encuesta obligatoria al pasar de `RESUELTO` a `CERRADO`.
- Evidencias fotograficas con Multer en disco (`uploads/tickets`); la base de datos
  solo guarda la ruta relativa y los metadatos.
- Notificaciones en tiempo real con Socket.io.
- Reportes y dashboard con agregaciones SQL.
- Documentacion interactiva con Swagger en `/api/docs`.
- Validacion de entrada con Zod, seguridad con Helmet y rate limiting.
- Logs estructurados con Pino.

## Requisitos

- Node.js 20 o superior.
- SQL Server 2019 o superior (Express/Developer sirve para desarrollo).
- `sqlcmd` solo si desea ejecutar los scripts SQL manualmente.

## Estructura del proyecto

```
ApiGrupoMacsa/
├── database/            Scripts DDL, triggers, seed, vistas y login
│   ├── 00_drop.sql
│   ├── 01_schema.sql
│   ├── 02_triggers.sql
│   ├── 03_seed.sql
│   ├── 04_views.sql
│   └── 05_login.sql
├── src/
│   ├── config/          Entorno, conexion SQL, Swagger
│   ├── constants/       Roles y estados de ticket
│   ├── middlewares/     Auth, errores, upload, validacion, rate limit
│   ├── modules/         auth, users, catalogs, assets, tickets, survey, reports
│   ├── routes/          Enrutador raiz /api
│   ├── scripts/         db-setup y seed-users
│   ├── shared/          Errores, HTTP, logger, paginacion
│   ├── sockets/         Servidor Socket.io y eventos de tickets
│   ├── app.ts
│   └── server.ts
├── uploads/tickets/     Evidencias en disco (ignorado por git)
├── apk/                 APK de la app Flutter lista para instalar
└── dist/                Salida compilada (npm run build)
```

## Instalacion

```powershell
cd C:\Users\mayte\Documents\ApiGrupoMacsa
npm install
Copy-Item .env.example .env
# Edite .env con sus credenciales de SQL Server y un JWT_SECRET propio
```

### Variables de entorno

| Variable | Descripcion | Ejemplo |
| --- | --- | --- |
| `NODE_ENV` | Entorno | `development` |
| `PORT` | Puerto HTTP | `3000` |
| `HOST` | Direccion de escucha | `0.0.0.0` |
| `API_PREFIX` | Prefijo de la API | `/api` |
| `CORS_ORIGINS` | Origenes permitidos (coma) | `*` |
| `PUBLIC_BASE_URL` | Host publico para URLs de adjuntos | `http://<IP_SERVIDOR>:3000` |
| `DB_SERVER` | Servidor SQL Server | `localhost` |
| `DB_PORT` | Puerto SQL Server | `1433` |
| `DB_NAME` | Base de datos | `DB_MACSA_TICKETS` |
| `DB_USER` / `DB_PASSWORD` | Credenciales SQL | `sa` / `...` |
| `DB_ENCRYPT` | Cifrado de conexion | `false` |
| `DB_TRUST_SERVER_CERTIFICATE` | Confiar en certificado local | `true` |
| `DB_APP_LOGIN_PASSWORD` | Password inyectada en `05_login.sql` (db:setup) | `...` |
| `ADMIN_DEMO_PASSWORD` | Contrasena fija del usuario `admin` (solo desarrollo) | `Macsa2026!` |
| `TECNICO_DEMO_PASSWORD` | Contrasena fija de `tecnico1`/`tecnico2` (solo desarrollo) | `Tecnico2026!` |
| `USUARIO_DEMO_PASSWORD` | Contrasena fija de `solicitante1`–`solicitante3` (solo desarrollo) | `Usuario2026!` |
| `AUDITOR_DEMO_PASSWORD` | Contrasena fija de `auditor1` (solo desarrollo) | `Auditor2026!` |
| `JWT_SECRET` | Secreto JWT (>= 32 caracteres) | `...` |
| `JWT_EXPIRES_IN` | Vigencia del token | `8h` |
| `UPLOAD_DIR` | Carpeta de evidencias | `uploads/tickets` |
| `MAX_UPLOAD_MB` | Tamano maximo por imagen | `5` |
| `APK_FILE_NAME` | Nombre del APK servido en `/apk/` | `MacsaTickets-v1.0.0.apk` |

> `.env` esta en `.gitignore`. No lo suba al repositorio.
> Si `DB_APP_LOGIN_PASSWORD` no esta definida, `db:setup` omite `05_login.sql`.

### Base de datos

Opcion automatica (recomendada):

```powershell
npm run db:setup          # crea DB, tablas, triggers, seed y vistas
npm run db:reset          # elimina y vuelve a crear todo
npm run seed:users        # usuarios demo con contrasenas fijas de .env (hash bcrypt)
npm run seed:reset        # reasigna TODAS las contrasenas fijas demo
npm run seed:reset -- tecnico1
npm run seed:reset -- solicitante1
```

Opcion manual con `sqlcmd` (el orden importa):

```powershell
sqlcmd -S localhost -U sa -P "TU_PASSWORD" -I -i database\01_schema.sql
sqlcmd -S localhost -U sa -P "TU_PASSWORD" -I -i database\02_triggers.sql
sqlcmd -S localhost -U sa -P "TU_PASSWORD" -I -i database\03_seed.sql
sqlcmd -S localhost -U sa -P "TU_PASSWORD" -I -i database\04_views.sql
sqlcmd -S localhost -U sa -P "TU_PASSWORD" -I -i database\05_login.sql
```

`-I` activa `QUOTED_IDENTIFIER ON`, necesario para los indices filtrados.

### Ejecucion

```powershell
npm run dev        # desarrollo con recarga (tsx watch)
npm run build      # compila TypeScript a dist/
npm start          # produccion
```

- API: `http://localhost:3000/api`
- Salud: `http://localhost:3000/api/health`
- Swagger: `http://localhost:3000/api/docs`
- Evidencias: `http://localhost:3000/uploads/tickets/...`

## Usuarios demo

Creados por `npm run seed:users`. **No hay contrasenas aleatorias**: todos los
valores vienen de `.env`, se hashean una sola vez con bcrypt y se guardan en
`dbo.Usuarios.password_hash`. El texto plano nunca se imprime ni se guarda.

| Usuario | Contrasena fija (`.env`) | Rol |
| --- | --- | --- |
| `admin` | `ADMIN_DEMO_PASSWORD` (p. ej. `Macsa2026!`) | ADMIN_IT |
| `tecnico1`, `tecnico2` | `TECNICO_DEMO_PASSWORD` (p. ej. `Tecnico2026!`) | TECNICO_IT |
| `solicitante1`–`solicitante3` | `USUARIO_DEMO_PASSWORD` (p. ej. `Usuario2026!`) | SOLICITANTE |
| `auditor1` | `AUDITOR_DEMO_PASSWORD` (p. ej. `Auditor2026!`) | AUDITOR |

`seed:users` se rechaza con `NODE_ENV=production` y **no sobrescribe** cuentas
existentes: solo crea las que faltan. Para volver a aplicar una contrasena fija
a una cuenta ya creada se requiere la accion explicita `npm run seed:reset -- <usuario>`
(o sin filtro para las siete cuentas). El evento se registra en
`AuditoriaAcciones` con el admin como actor, el usuario afectado y hora local
de Honduras (UTC-6). Opcionalmente `npx tsx src/scripts/seed-users.ts --reset
<usuario> --password <valor>` asigna un valor puntual (8-100 caracteres).

En produccion las contrasenas se administran desde la app: **Perfil → Usuarios
→ Asignar o cambiar contrasena**. El endpoint es `PATCH /api/usuarios/:id` con
`{ "password": "..." }` y solo responde a `ADMIN_IT`. Editar otros datos no
toca `password_hash`. Al cambiar una contrasena, los tokens emitidos antes
dejan de ser validos.

> Si al iniciar sesion aparece `Invalid object name 'dbo.AuditoriaAcciones'`,
> significa que falta la migracion de auditoria: ejecute `npm run db:setup`
> (o aplique `database/12_auditoria.sql`) y vuelva a intentar. El login escribe
> el evento `INICIAR_SESION`, por lo que la tabla debe existir antes de entrar.

## Endpoints principales

Todos los endpoints (salvo `/health` y `/auth/login`) requieren
`Authorization: Bearer <token>`.

### Autenticacion

| Metodo | Ruta | Descripcion |
| --- | --- | --- |
| POST | `/api/auth/login` | Inicia sesion y devuelve `{ token, user }` |
| GET | `/api/auth/me` | Datos del usuario autenticado |
| POST | `/api/auth/change-password` | Cambia la contrasena propia (exige la actual) |
| POST | `/api/auth/logout` | Cierra sesion (registro de auditoria) |
| PATCH | `/api/usuarios/:id` | Asigna/cambia contrasena ajena con `{ "password": "..." }` (solo `ADMIN_IT`) |

### Tickets

| Metodo | Ruta | Descripcion |
| --- | --- | --- |
| GET | `/api/tickets` | Lista paginada con filtros (`estado`, `prioridad`, `search`, `page`, `limit`) |
| GET | `/api/tickets/resumen` | Contadores para el usuario actual |
| GET | `/api/tickets/:id` | Detalle con adjuntos e historial |
| POST | `/api/tickets` | Crea ticket (multipart, campo `imagen` opcional) |
| PATCH | `/api/tickets/:id/asignar` | Asigna tecnico (solo `ADMIN_IT`) |
| PATCH | `/api/tickets/:id/estado` | Cambia estado segun reglas de rol |
| POST | `/api/tickets/:id/notas` | Agrega nota al kardex |
| POST | `/api/tickets/:id/adjuntos` | Agrega evidencia (multipart, campo `imagen`) |
| DELETE | `/api/tickets/:id` | Baja logica auditada del ticket (admin, tecnico asignado o solicitante dueno) |

### Auditoria (solo `ADMIN_IT`)

Cada eliminacion guarda primero un snapshot completo en `dbo.AuditoriaAcciones`;
la tabla no tiene FK hacia las entidades, por lo que el historial sobrevive a
las bajas. Tambien se registran altas, ediciones, cambios de rol/estado,
asignaciones, notas, evidencia, encuestas e inicios/cierres de sesion.
Cada alta de usuario y cada asignacion/cambio de contrasena quedan auditados
con el actor (`id_usuario_actor`, `nombre_actor`, `rol_actor`) y el usuario
afectado en `resumen_datos`. `fecha_evento` se escribe siempre en hora local
de Honduras (UTC-6, sin horario de verano) y se devuelve sin sufijo `Z` para
que Flutter no vuelva a desplazarla.

| Metodo | Ruta | Descripcion |
| --- | --- | --- |
| GET | `/api/auditoria` | Historial paginado, ordenado por fecha descendente |

Filtros disponibles (combinables): `desde`, `hasta` (`YYYY-MM-DD` o ISO),
`rol` (`ADMIN_IT`, `TECNICO_IT`, `SOLICITANTE`), `id_usuario_actor`,
`entidad` (`Ticket`, `Equipo`, `Empleado`, `Usuario`, ...), `accion`,
`solo_eliminaciones=true`, `search`, `page` y `limit`.

Ejemplo:

```text
GET /api/auditoria?desde=2026-11-01&hasta=2026-11-30&rol=TECNICO_IT&entidad=Ticket
```

### Encuestas, reportes y catalogos

| Metodo | Ruta | Descripcion |
| --- | --- | --- |
| GET | `/api/catalogos/tickets` | Catalogos dinamicos de la app (estados, prioridades, categorias de equipo, estados operativos y roles) |
| GET | `/api/encuestas/:idTicket` | Encuesta del ticket (si existe) |
| POST | `/api/encuestas/:idTicket` | Registra encuesta y cierra el ticket |
| GET | `/api/reportes/dashboard` | KPIs generales |
| GET | `/api/reportes/por-estado` | Distribucion por estado |
| GET | `/api/reportes/por-prioridad` | Distribucion por prioridad |
| GET | `/api/reportes/por-categoria` | Distribucion por categoria |
| GET | `/api/reportes/por-departamento` | Distribucion por departamento |
| GET | `/api/reportes/top-equipos` | Equipos con mas fallas |
| GET | `/api/reportes/top-solicitantes` | Solicitantes con mas tickets |
| GET | `/api/reportes/tiempos-resolucion` | Tiempo promedio por tecnico/categoria |
| GET | `/api/reportes/satisfaccion` | Resumen y distribucion de encuestas |
| GET | `/api/reportes/tendencia?dias=30` | Serie diaria de creados/atendidos |
| GET | `/api/departamentos` | Catalogo de departamentos |
| GET | `/api/categorias` | Catalogo de categorias |
| GET | `/api/equipos` | Activos con filtros y paginacion |
| GET | `/api/usuarios/tecnicos` | Tecnicos activos (para asignacion) |

Consulte Swagger en `/api/docs` para el contrato completo de request/response.

## Eventos Socket.io

El cliente se conecta enviando el JWT en `auth.token`:

```js
io('http://servidor:3000', { auth: { token } });
```

El servidor valida el mismo token contra la base de datos que el middleware
HTTP: si la contrasena, el rol o el estado del usuario cambiaron, el token
anterior tambien se rechaza en Socket.io.

| Evento | Destinatarios | Momento |
| --- | --- | --- |
| `ticket:creado` | `ADMIN_IT` | Se registra un ticket nuevo |
| `ticket:asignado` | Tecnico asignado | Se asigna o reasigna un ticket |
| `ticket:actualizado` | Solicitante | Cambio de estado, nota o adjunto |

Todos estos eventos y `notificacion:nueva` incluyen `sound: "ticket_alert"` y
`alert_key` para que la app reproduzca una unica alerta sonora.

## Notificaciones push (FCM, opcional)

Con `FCM_ENABLED=true` y credenciales de Firebase (ver `.env.example`), la API
envia la misma alerta a los dispositivos registrados. El payload incluye
`android.notification.sound = "ticket_alert"`,
`apns.payload.aps.sound = "ticket_alert.wav"` y `data.sound`.

| Metodo | Ruta | Descripcion |
| --- | --- | --- |
| POST | `/api/push/token` | Registra `{ token, plataforma }` (`android` o `ios`) |
| DELETE | `/api/push/token` | Elimina `{ token }` del usuario actual |

La tabla `dbo.DispositivosToken` se crea con `npm run db:setup`.

## Pruebas y validacion

```powershell
npm run typecheck    # verificacion de tipos
npm run build        # compilacion
npm test             # Vitest
```

## Seguridad

- Contrasenas con bcrypt (nunca en texto plano).
- JWT firmado con `HS256`; ajuste `JWT_EXPIRES_IN` segun su politica.
- Helmet para cabeceras HTTP y `express-rate-limit` en autenticacion.
- Validacion estricta con Zod en body, params y query.
- Triggers de base de datos que:
  - bloquean `DELETE` sobre tickets,
  - impiden modificar el kardex,
  - validan transiciones de estado, rol del tecnico y reglas de encuesta,
  - generan folios `TCK-YYYY-####` con `SecuenciasTicket`.
- Los adjuntos se validan por MIME y tamano antes de escribir en disco.

## APK

El APK de la aplicacion Flutter se publica en `apk/MacsaTickets-v1.0.0.apk`.
Para generar uno nuevo apuntando a otro servidor:

```powershell
cd C:\Users\mayte\Documents\ProyectoGrupoMacsa
flutter build apk --release --dart-define=API_URL=http://<IP_SERVIDOR>:3000
Copy-Item build\app\outputs\flutter-apk\app-release.apk ..\ApiGrupoMacsa\apk\MacsaTickets-v1.0.0.apk -Force
```

## Despliegue

Consulte `DEPLOY.md` en el proyecto Flutter para la guia paso a paso de
instalacion en planta (SQL Server, servicio de Windows, red y APK).
