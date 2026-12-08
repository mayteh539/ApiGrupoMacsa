import fs from 'node:fs';
import path from 'node:path';
import * as sql from 'mssql';
import { env } from '../config/environment';

const SETUP_FILES = [
  '01_schema.sql',
  '02_triggers.sql',
  '03_seed.sql',
  '04_views.sql',
  '05_login.sql',
  '06_actualizacion_catalogos.sql',
  '07_departamentos_equipos_finales.sql',
  '08_notificaciones.sql',
  '10_empleados.sql',
  '11_catalogos.sql',
  '12_auditoria.sql',
  '13_push_tokens.sql',
  '14_roles_auditor.sql',
  '15_tiempos_conformidad_permisos.sql',
];

/** El login de aplicacion solo se crea cuando el secreto viene del entorno. */
function renderSql(fileName: string, content: string): string {
  if (fileName !== '05_login.sql') return content;
  const password = env.DB_APP_LOGIN_PASSWORD;
  if (!password) {
    throw new Error(
      'Defina DB_APP_LOGIN_PASSWORD en el entorno para ejecutar 05_login.sql',
    );
  }
  const escaped = password.replace(/'/g, "''");
  return content.replace(/\$\{DB_APP_LOGIN_PASSWORD\}/g, escaped);
}

function splitBatches(content: string): string[] {
  return content
    .split(/^\s*GO\s*$/gim)
    .map((batch) => batch.trim())
    .filter((batch) => batch.length > 0);
}

async function runFile(pool: sql.ConnectionPool, fileName: string): Promise<void> {
  const fullPath = path.resolve(process.cwd(), 'database', fileName);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`No se encontro el archivo ${fullPath}`);
  }

  const batches = splitBatches(renderSql(fileName, fs.readFileSync(fullPath, 'utf8')));
  console.log(`\n> ${fileName} (${batches.length} lotes)`);

  for (let index = 0; index < batches.length; index += 1) {
    try {
      await pool.request().batch(batches[index]);
      console.log(`  [ok] lote ${index + 1}/${batches.length}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`  [error] lote ${index + 1}/${batches.length}: ${message}`);
      throw error;
    }
  }
}

async function main(): Promise<void> {
  const reset = process.argv.includes('--reset');

  const pool = new sql.ConnectionPool({
    server: env.DB_SERVER,
    port: env.DB_PORT,
    database: 'master',
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    options: {
      encrypt: env.DB_ENCRYPT,
      trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE,
      enableArithAbort: true,
    },
    pool: { max: 1, min: 1, idleTimeoutMillis: 30_000 },
  });

  console.log(`Conectando a ${env.DB_SERVER}:${env.DB_PORT} como ${env.DB_USER}...`);
  await pool.connect();

  try {
    if (reset) {
      console.log('\n[!] Eliminando la base de datos DB_MACSA_TICKETS...');
      await runFile(pool, '00_drop.sql');
    }

    for (const file of SETUP_FILES) {
      if (file === '05_login.sql' && !env.DB_APP_LOGIN_PASSWORD) {
        console.log('\n[skip] 05_login.sql: defina DB_APP_LOGIN_PASSWORD para crear el login');
        continue;
      }
      await runFile(pool, file);
    }

    console.log('\nBase de datos preparada correctamente.');
    console.log('Siguiente paso: npm run seed:users');
  } finally {
    await pool.close();
  }
}

main().catch((error) => {
  console.error('\nFallo la preparacion de la base de datos.');
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
