import bcrypt from 'bcryptjs';
import * as sql from 'mssql';
import { env } from '../config/environment';

interface DemoUser {
  usuario: string;
  password: string;
  nombre_completo: string;
  rol: string;
  departamento: string;
  correo: string;
  telefono: string;
}

const DEMO_USERS: DemoUser[] = [
  {
    usuario: 'admin',
    password: 'Macsa2026!',
    nombre_completo: 'Administrador de IT',
    rol: 'ADMIN_IT',
    departamento: 'Tecnologias de la Informacion',
    correo: 'admin@grupomacsa.local',
    telefono: '555-100-0001',
  },
  {
    usuario: 'tecnico1',
    password: 'Tecnico2026!',
    nombre_completo: 'Juan Perez',
    rol: 'TECNICO_IT',
    departamento: 'Tecnologias de la Informacion',
    correo: 'juan.perez@grupomacsa.local',
    telefono: '555-100-0002',
  },
  {
    usuario: 'tecnico2',
    password: 'Tecnico2026!',
    nombre_completo: 'Maria Lopez',
    rol: 'TECNICO_IT',
    departamento: 'Tecnologias de la Informacion',
    correo: 'maria.lopez@grupomacsa.local',
    telefono: '555-100-0003',
  },
  {
    usuario: 'solicitante1',
    password: 'Solicitante2026!',
    nombre_completo: 'Carlos Ramirez',
    rol: 'SOLICITANTE',
    departamento: 'Produccion',
    correo: 'carlos.ramirez@grupomacsa.local',
    telefono: '555-200-0001',
  },
  {
    usuario: 'solicitante2',
    password: 'Solicitante2026!',
    nombre_completo: 'Ana Torres',
    rol: 'SOLICITANTE',
    departamento: 'Empaque',
    correo: 'ana.torres@grupomacsa.local',
    telefono: '555-200-0002',
  },
  {
    usuario: 'solicitante3',
    password: 'Solicitante2026!',
    nombre_completo: 'Luis Gomez',
    rol: 'SOLICITANTE',
    departamento: 'Calidad',
    correo: 'luis.gomez@grupomacsa.local',
    telefono: '555-200-0003',
  },
];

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

async function main(): Promise<void> {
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
  console.log(`Sembrando usuarios demo en ${env.DB_NAME}...\n`);

  try {
    for (const user of DEMO_USERS) {
      const existing = await pool
        .request()
        .input('usuario', sql.NVarChar(50), user.usuario)
        .query<{ id_usuario: number }>(
          'SELECT id_usuario FROM dbo.Usuarios WHERE usuario = @usuario',
        );

      if (existing.recordset.length > 0) {
        console.log(`  = ${user.usuario} ya existe, sin cambios`);
        continue;
      }

      const idRol = await getRoleId(pool, user.rol);
      const idDepartamento = await getDepartmentId(pool, user.departamento);
      const passwordHash = await bcrypt.hash(user.password, 12);

      await pool
        .request()
        .input('id_rol', sql.Int, idRol)
        .input('id_departamento', sql.Int, idDepartamento)
        .input('nombre_completo', sql.NVarChar(120), user.nombre_completo)
        .input('usuario', sql.NVarChar(50), user.usuario)
        .input('password_hash', sql.NVarChar(255), passwordHash)
        .input('correo', sql.NVarChar(100), user.correo)
        .input('telefono', sql.NVarChar(20), user.telefono)
        .query(`
          INSERT INTO dbo.Usuarios
            (id_rol, id_departamento, nombre_completo, usuario, password_hash, correo, telefono, activo)
          VALUES
            (@id_rol, @id_departamento, @nombre_completo, @usuario, @password_hash, @correo, @telefono, 1)
        `);

      console.log(`  + ${user.usuario} (${user.rol}) creado`);
    }

    console.log('\nCredenciales demo:');
    console.log('  admin        / Macsa2026!       (ADMIN_IT)');
    console.log('  tecnico1     / Tecnico2026!     (TECNICO_IT)');
    console.log('  tecnico2     / Tecnico2026!     (TECNICO_IT)');
    console.log('  solicitante1 / Solicitante2026! (SOLICITANTE)');
    console.log('  solicitante2 / Solicitante2026! (SOLICITANTE)');
    console.log('  solicitante3 / Solicitante2026! (SOLICITANTE)');
  } finally {
    await pool.close();
  }
}

main().catch((error) => {
  console.error('Fallo el sembrado de usuarios.');
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
