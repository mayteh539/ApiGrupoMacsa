import bcrypt from 'bcryptjs';
import * as sql from 'mssql';
import { env, isProduction } from '../config/environment';
import { ROLES, type Role } from '../constants/roles.constant';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
} from '../modules/auditoria/auditoria.constants';

interface DemoUser {
  usuario: string;
  nombre_completo: string;
  rol: Role;
  departamento: string;
  correo: string;
  telefono: string;
}

interface AuditActor {
  idUsuario: number;
  nombre: string;
  rol: Role;
}

const DEMO_USERS: DemoUser[] = [
  {
    usuario: 'admin',
    nombre_completo: 'Administrador de IT',
    rol: 'ADMIN_IT',
    departamento: 'Administracion',
    correo: 'admin@grupomacsa.local',
    telefono: '555-100-0001',
  },
  {
    usuario: 'tecnico1',
    nombre_completo: 'Juan Perez',
    rol: 'TECNICO_IT',
    departamento: 'Administracion',
    correo: 'juan.perez@grupomacsa.local',
    telefono: '555-100-0002',
  },
  {
    usuario: 'tecnico2',
    nombre_completo: 'Maria Lopez',
    rol: 'TECNICO_IT',
    departamento: 'Administracion',
    correo: 'maria.lopez@grupomacsa.local',
    telefono: '555-100-0003',
  },
  {
    usuario: 'solicitante1',
    nombre_completo: 'Carlos Ramirez',
    rol: 'SOLICITANTE',
    departamento: 'Produccion',
    correo: 'carlos.ramirez@grupomacsa.local',
    telefono: '555-200-0001',
  },
  {
    usuario: 'solicitante2',
    nombre_completo: 'Ana Torres',
    rol: 'SOLICITANTE',
    departamento: 'Produccion',
    correo: 'ana.torres@grupomacsa.local',
    telefono: '555-200-0002',
  },
  {
    usuario: 'solicitante3',
    nombre_completo: 'Luis Gomez',
    rol: 'SOLICITANTE',
    departamento: 'Control de Calidad',
    correo: 'luis.gomez@grupomacsa.local',
    telefono: '555-200-0003',
  },
  {
    usuario: 'auditor1',
    nombre_completo: 'Sofia Mendez',
    rol: 'AUDITOR',
    departamento: 'Administracion',
    correo: 'sofia.mendez@grupomacsa.local',
    telefono: '555-300-0001',
  },
];

/** Variables que definen la contrasena fija de cada rol demo. */
const VARIABLES_CONTRASENA: Record<Role, string> = {
  [ROLES.ADMIN_IT]: 'ADMIN_DEMO_PASSWORD',
  [ROLES.TECNICO_IT]: 'TECNICO_DEMO_PASSWORD',
  [ROLES.SOLICITANTE]: 'USUARIO_DEMO_PASSWORD',
  [ROLES.AUDITOR]: 'AUDITOR_DEMO_PASSWORD',
};

const CONTRASENAS_FIJAS: Record<Role, string | undefined> = {
  [ROLES.ADMIN_IT]: env.ADMIN_DEMO_PASSWORD,
  [ROLES.TECNICO_IT]: env.TECNICO_DEMO_PASSWORD,
  [ROLES.SOLICITANTE]: env.USUARIO_DEMO_PASSWORD,
  [ROLES.AUDITOR]: env.AUDITOR_DEMO_PASSWORD,
};

/**
 * Contrasenas fijas por rol. No se generan valores aleatorios ni se improvisa
 * un valor por defecto: si falta la variable, el sembrado falla con un mensaje
 * claro antes de dejar una cuenta inaccesible.
 */
function passwordPara(user: DemoUser, passwordFijo?: string): string {
  if (passwordFijo) return passwordFijo;
  const password = CONTRASENAS_FIJAS[user.rol];
  if (!password) {
    throw new Error(
      `Defina ${VARIABLES_CONTRASENA[user.rol]} en .env para sembrar ${user.usuario}`,
    );
  }
  return password;
}

const ROLES_IT: ReadonlySet<Role> = new Set([ROLES.ADMIN_IT, ROLES.TECNICO_IT]);

function esRolIt(rol: Role): boolean {
  return ROLES_IT.has(rol);
}

interface EmployeeSource {
  nombre: string;
  correo: string | null;
  telefono: string | null;
}

/**
 * Busca un empleado activo del equipo de IT que pueda respaldar la cuenta.
 * Se compara primero por nombre y luego por correo para reaprovechar los
 * registros creados manualmente desde la administracion.
 */
async function buscarEmpleadoIt(
  pool: sql.ConnectionPool,
  origen: EmployeeSource,
): Promise<number | null> {
  const porNombre = await pool
    .request()
    .input('nombre', sql.NVarChar(120), origen.nombre)
    .query<{ id_empleado: number }>(
      `SELECT TOP 1 id_empleado
         FROM dbo.Empleados
        WHERE nombre = @nombre
          AND es_personal_it = 1
          AND activo = 1
        ORDER BY id_empleado`,
    );
  const encontrado = porNombre.recordset[0]?.id_empleado;
  if (encontrado !== undefined) return encontrado;

  if (origen.correo) {
    const porCorreo = await pool
      .request()
      .input('correo', sql.NVarChar(100), origen.correo)
      .query<{ id_empleado: number; es_personal_it: boolean; activo: boolean }>(
        `SELECT TOP 1 id_empleado, es_personal_it, activo
           FROM dbo.Empleados
          WHERE correo = @correo
          ORDER BY id_empleado`,
      );
    const fila = porCorreo.recordset[0];
    if (fila?.es_personal_it && fila.activo) return fila.id_empleado;
  }

  return null;
}

/**
 * Crea el empleado de IT que falta para una cuenta tecnica. La cuenta no puede
 * recibir tickets sin un empleado activo marcado como personal de IT, por lo
 * que el sembrado lo asegura en lugar de dejar el vinculo en NULL.
 */
async function crearEmpleadoIt(
  pool: sql.ConnectionPool,
  origen: EmployeeSource,
): Promise<number> {
  let correo = origen.correo;
  if (correo) {
    const correoTomado = await pool
      .request()
      .input('correo', sql.NVarChar(100), correo)
      .query<{ existe: number }>(
        'SELECT COUNT(*) AS existe FROM dbo.Empleados WHERE correo = @correo',
      );
    if ((correoTomado.recordset[0]?.existe ?? 0) > 0) correo = null;
  }

  const insertado = await pool
    .request()
    .input('nombre', sql.NVarChar(120), origen.nombre)
    .input('puesto', sql.NVarChar(100), 'Soporte Tecnico')
    .input('area', sql.NVarChar(100), 'Administracion')
    .input('correo', sql.NVarChar(100), correo)
    .input('telefono', sql.NVarChar(20), origen.telefono)
    .query<{ id_empleado: number }>(
      `INSERT INTO dbo.Empleados
         (nombre, puesto, area_centro_costo, es_personal_it, correo, telefono, activo)
       OUTPUT INSERTED.id_empleado
       VALUES (@nombre, @puesto, @area, 1, @correo, @telefono, 1)`,
    );
  return insertado.recordset[0]!.id_empleado;
}

async function asegurarEmpleadoIt(
  pool: sql.ConnectionPool,
  origen: EmployeeSource,
): Promise<number> {
  const existente = await buscarEmpleadoIt(pool, origen);
  return existente ?? crearEmpleadoIt(pool, origen);
}

async function getRoleId(pool: sql.ConnectionPool, nombreRol: string): Promise<number> {
  const result = await pool
    .request()
    .input('nombre_rol', sql.NVarChar(50), nombreRol)
    .query<{ id_rol: number }>('SELECT id_rol FROM dbo.Roles WHERE nombre_rol = @nombre_rol');

  const row = result.recordset[0];
  if (!row) throw new Error(`No existe el rol ${nombreRol}. Ejecute primero npm run db:setup`);
  return row.id_rol;
}

async function getDepartmentId(
  pool: sql.ConnectionPool,
  nombreDepartamento: string,
): Promise<number> {
  const result = await pool
    .request()
    .input('nombre_departamento', sql.NVarChar(100), nombreDepartamento)
    .query<{ id_departamento: number }>(
      'SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = @nombre_departamento',
    );

  const row = result.recordset[0];
  if (!row) {
    throw new Error(
      `No existe el departamento ${nombreDepartamento}. Ejecute primero npm run db:setup`,
    );
  }
  return row.id_departamento;
}

/** El actor de estos cambios siempre es la cuenta administradora del sistema. */
async function obtenerActorAdmin(pool: sql.ConnectionPool): Promise<AuditActor> {
  const result = await pool
    .request()
    .input('usuario', sql.NVarChar(50), 'admin')
    .query<{ id_usuario: number; nombre_completo: string }>(
      `SELECT u.id_usuario, u.nombre_completo
         FROM dbo.Usuarios u
        INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
        WHERE u.usuario = @usuario AND r.nombre_rol = N'ADMIN_IT'`,
    );

  const row = result.recordset[0];
  if (!row) throw new Error('No existe la cuenta admin (ADMIN_IT). Ejecute primero npm run seed:users');
  return {
    idUsuario: row.id_usuario,
    nombre: row.nombre_completo,
    rol: ROLES.ADMIN_IT,
  };
}

/**
 * Escribe un evento de auditoria con hora local de Honduras (UTC-6, sin DST).
 * Si la tabla todavia no existe (db:setup pendiente), omite el evento sin
 * impedir la mutacion que se esta realizando.
 */
async function registrarEvento(
  request: sql.Request,
  params: {
    registroId: number;
    accion: string;
    actor: AuditActor;
    resumen: Record<string, unknown>;
  },
): Promise<void> {
  const existe = await request.query<{ existe: number }>(
    `SELECT CASE WHEN OBJECT_ID(N'dbo.AuditoriaAcciones', N'U') IS NULL
                 THEN 0 ELSE 1 END AS existe`,
  );
  if (existe.recordset[0]?.existe !== 1) return;

  request.input('entidad', sql.NVarChar(50), AUDIT_ENTITIES.USUARIO);
  request.input('registro_id', sql.Int, params.registroId);
  request.input('accion', sql.NVarChar(30), params.accion);
  request.input('id_usuario_actor', sql.Int, params.actor.idUsuario);
  request.input('nombre_actor', sql.NVarChar(120), params.actor.nombre);
  request.input('rol_actor', sql.NVarChar(50), params.actor.rol);
  request.input(
    'resumen_datos',
    sql.NVarChar(sql.MAX),
    JSON.stringify(params.resumen),
  );
  await request.query(`
    INSERT INTO dbo.AuditoriaAcciones
      (entidad, registro_id, accion, id_usuario_actor, nombre_actor, rol_actor, resumen_datos, fecha_evento)
    VALUES
      (@entidad, @registro_id, @accion, @id_usuario_actor, @nombre_actor, @rol_actor, @resumen_datos,
       DATEADD(HOUR, -6, SYSUTCDATETIME()))
  `);
}

/**
 * Restablece la contraseña de una cuenta demo ya existente.
 * La mutacion y su evento de auditoria comparten la misma transaccion.
 */
async function resetPassword(
  pool: sql.ConnectionPool,
  params: {
    idUsuario: number;
    user: DemoUser;
    passwordHash: string;
    actor: AuditActor;
  },
): Promise<void> {
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    const update = new sql.Request(transaction);
    update.input('id_usuario', sql.Int, params.idUsuario);
    update.input('password_hash', sql.NVarChar(255), params.passwordHash);
    await update.query(`
      UPDATE dbo.Usuarios
         SET password_hash = @password_hash,
             activo = 1
       WHERE id_usuario = @id_usuario
    `);

    await registrarEvento(new sql.Request(transaction), {
      registroId: params.idUsuario,
      accion: AUDIT_ACTIONS.CAMBIAR_CONTRASENA,
      actor: params.actor,
      resumen: {
        motivo: 'Contrasena asignada desde script local con accion explicita',
        usuario_afectado: params.user.usuario,
        rol_afectado: params.user.rol,
      },
    });

    await transaction.commit();
  } catch (error) {
    try {
      await transaction.rollback();
    } catch {
      /* la transaccion ya fue revertida por SQL Server */
    }
    throw error;
  }
}

async function main(): Promise<void> {
  if (isProduction) {
    throw new Error('El sembrado de usuarios demo esta deshabilitado en produccion');
  }

  const args = process.argv.slice(2);
  const resetExisting = args.includes('--reset');

  const valorDe = (...flags: string[]): string | undefined => {
    for (const flag of flags) {
      const indice = args.indexOf(flag);
      if (indice >= 0) return args[indice + 1];
    }
    return undefined;
  };

  // npm puede consumir "--usuario" como flag propio, asi que tambien se acepta
  // el usuario como argumento posicional: npm run seed:reset -- admin
  const usuarioFiltro =
    valorDe('--usuario', '--user') ??
    args.find(
      (arg, indice) =>
        !arg.startsWith('-') &&
        args[indice - 1] !== '--pwd' &&
        args[indice - 1] !== '--password',
    );
  const passwordFijo = valorDe('--pwd', '--password');
  const restablecer = resetExisting || passwordFijo !== undefined;

  if (
    passwordFijo !== undefined &&
    (passwordFijo.length < 8 || passwordFijo.length > 100)
  ) {
    throw new Error('La contrasena temporal debe tener entre 8 y 100 caracteres');
  }

  const usuarios = usuarioFiltro
    ? DEMO_USERS.filter((user) => user.usuario === usuarioFiltro)
    : DEMO_USERS;

  if (usuarios.length === 0) {
    throw new Error(
      `No existe el usuario demo "${usuarioFiltro}". ` +
        `Usuarios validos: ${DEMO_USERS.map((user) => user.usuario).join(', ')}`,
    );
  }

  const pool = new sql.ConnectionPool({
    server: env.DB_SERVER,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    options: {
      encrypt: env.DB_ENCRYPT,
      trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE,
      enableArithAbort: true,
    },
    pool: { max: 1, min: 0 },
  });

  await pool.connect();
  console.log(
    `${restablecer ? 'Restableciendo' : 'Sembrando'} usuarios demo en ${env.DB_NAME}...\n`,
  );

  let actorAdmin: AuditActor | null = null;
  const actorDeSistema = async (): Promise<AuditActor> => {
    actorAdmin ??= await obtenerActorAdmin(pool);
    return actorAdmin;
  };

  try {
    for (const user of usuarios) {
      const existing = await pool
        .request()
        .input('usuario', sql.NVarChar(50), user.usuario)
        .query<{
          id_usuario: number;
          id_empleado: number | null;
          nombre_completo: string;
          correo: string | null;
          telefono: string | null;
          empleado_it: boolean | null;
          empleado_activo: boolean | null;
        }>(
          `SELECT u.id_usuario, u.id_empleado, u.nombre_completo, u.correo, u.telefono,
                  e.es_personal_it AS empleado_it, e.activo AS empleado_activo
             FROM dbo.Usuarios u
             LEFT JOIN dbo.Empleados e ON e.id_empleado = u.id_empleado
            WHERE u.usuario = @usuario`,
        );

      const actual = existing.recordset[0];
      const idUsuario = actual?.id_usuario;

      if (idUsuario !== undefined) {
        // Una cuenta de IT solo puede recibir tickets cuando esta respaldada por
        // un empleado activo marcado como personal de IT. Las cuentas demo
        // antiguas se crearon sin ese vinculo, asi que se repara al sembrar.
        if (
          esRolIt(user.rol) &&
          !(
            actual.id_empleado != null &&
            actual.empleado_it === true &&
            actual.empleado_activo === true
          )
        ) {
          const idEmpleado = await asegurarEmpleadoIt(pool, {
            nombre: actual.nombre_completo,
            correo: actual.correo,
            telefono: actual.telefono,
          });
          await pool
            .request()
            .input('id_usuario', sql.Int, idUsuario)
            .input('id_empleado', sql.Int, idEmpleado)
            .query(
              `UPDATE dbo.Usuarios
                  SET id_empleado = @id_empleado
                WHERE id_usuario = @id_usuario`,
            );
          console.log(
            `  ~ ${user.usuario} vinculado al empleado de IT #${idEmpleado}`,
          );
        }

        if (restablecer) {
          const password = passwordPara(user, passwordFijo);
          const passwordHash = await bcrypt.hash(password, 12);
          await resetPassword(pool, {
            idUsuario,
            user,
            passwordHash,
            actor: await actorDeSistema(),
          });
          console.log(`  ~ ${user.usuario} contrasena fija asignada`);
        } else if (user.usuario === 'admin') {
          await pool
            .request()
            .input('nombre_completo', sql.NVarChar(120), user.nombre_completo)
            .input('usuario', sql.NVarChar(50), user.usuario)
            .query(
              `UPDATE dbo.Usuarios
                  SET nombre_completo = @nombre_completo
                WHERE usuario = @usuario`,
            );
          console.log(`  ~ ${user.usuario} nombre normalizado`);
        } else {
          console.log(`  = ${user.usuario} ya existe, sin cambios`);
        }
        continue;
      }

      const idRol = await getRoleId(pool, user.rol);
      const idDepartamento = await getDepartmentId(pool, user.departamento);
      const idEmpleado = esRolIt(user.rol)
        ? await asegurarEmpleadoIt(pool, {
            nombre: user.nombre_completo,
            correo: user.correo,
            telefono: user.telefono,
          })
        : null;
      const password = passwordPara(user, passwordFijo);
      const passwordHash = await bcrypt.hash(password, 12);

      const inserted = await pool
        .request()
        .input('id_rol', sql.Int, idRol)
        .input('id_departamento', sql.Int, idDepartamento)
        .input('nombre_completo', sql.NVarChar(120), user.nombre_completo)
        .input('usuario', sql.NVarChar(50), user.usuario)
        .input('password_hash', sql.NVarChar(255), passwordHash)
        .input('correo', sql.NVarChar(100), user.correo)
        .input('telefono', sql.NVarChar(20), user.telefono)
        .input('id_empleado', sql.Int, idEmpleado)
        .query<{ id_usuario: number }>(`
          INSERT INTO dbo.Usuarios
            (id_rol, id_departamento, nombre_completo, usuario, password_hash, correo, telefono, activo, id_empleado)
          VALUES
            (@id_rol, @id_departamento, @nombre_completo, @usuario, @password_hash, @correo, @telefono, 1, @id_empleado);
          SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_usuario;
        `);

      const idUsuarioCreado = inserted.recordset[0]!.id_usuario;
      if (user.rol === ROLES.ADMIN_IT) {
        actorAdmin = {
          idUsuario: idUsuarioCreado,
          nombre: user.nombre_completo,
          rol: ROLES.ADMIN_IT,
        };
      }
      await registrarEvento(pool.request(), {
        registroId: idUsuarioCreado,
        accion: AUDIT_ACTIONS.CREAR,
        actor: await actorDeSistema(),
        resumen: {
          motivo: 'Usuario demo creado desde script local',
          usuario_afectado: user.usuario,
          rol_afectado: user.rol,
        },
      });

      console.log(`  + ${user.usuario} (${user.rol}) creado`);
    }

    console.log('\nContrasenas fijas configuradas en .env (no se imprimen por seguridad):');
    for (const user of usuarios) {
      console.log(`  ${user.usuario.padEnd(13)} ${user.rol}`);
    }
  } finally {
    await pool.close();
  }
}

main().catch((error) => {
  console.error('Fallo el sembrado o restablecimiento de usuarios.');
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
