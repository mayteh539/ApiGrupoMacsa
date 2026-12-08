import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../config/database', () => ({
  query: vi.fn(),
  queryOne: vi.fn(),
}));

vi.mock('../../config/environment', () => ({
  env: {
    JWT_SECRET: 'test-secret-con-al-menos-32-caracteres',
    JWT_EXPIRES_IN: '8h',
  },
  isProduction: false,
}));

vi.mock('../auditoria/auditoria.service', () => ({
  recordAudit: vi.fn(),
}));

const JWT_SECRET = 'test-secret-con-al-menos-32-caracteres';

import { query, queryOne } from '../../config/database';
import { recordAudit } from '../auditoria/auditoria.service';
import { getSessionUser, login, passwordSignature } from './auth.service';

const mockQuery = vi.mocked(query);
const mockQueryOne = vi.mocked(queryOne);
const mockRecordAudit = vi.mocked(recordAudit);

function technicoRow(passwordHash: string) {
  return {
    id_usuario: 2,
    id_rol: 2,
    id_departamento: 1,
    nombre_completo: 'Juan Perez',
    usuario: 'tecnico1',
    password_hash: passwordHash,
    correo: null,
    telefono: null,
    activo: true,
    fecha_creacion: '2026-01-01T00:00:00.000Z',
    ultimo_acceso: null,
    rol: 'TECNICO_IT',
    departamento: 'Administracion',
  };
}

describe('autenticacion y contrasenas hasheadas', () => {
  beforeEach(() => {
    mockQuery.mockReset();
    mockQueryOne.mockReset();
    mockRecordAudit.mockReset();
  });

  it('compara la contrasena correcta contra el hash y emite un token con la firma del hash', async () => {
    const hash = await bcrypt.hash('Tecnico2026!', 12);
    mockQueryOne.mockResolvedValueOnce(technicoRow(hash) as never);
    mockQuery.mockResolvedValueOnce([] as never);

    const result = await login('tecnico1', 'Tecnico2026!');

    expect(result.user.usuario).toBe('tecnico1');
    const payload = jwt.verify(result.token, JWT_SECRET) as jwt.JwtPayload;
    expect(payload.pwd_sig).toBe(passwordSignature(hash));
    expect(mockRecordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ accion: 'INICIAR_SESION' }),
    );
  });

  it('rechaza una contrasena incorrecta sin escribir ultimo_acceso', async () => {
    const hash = await bcrypt.hash('Tecnico2026!', 12);
    mockQueryOne.mockResolvedValueOnce(technicoRow(hash) as never);

    await expect(login('tecnico1', 'OtraContrasena2026!')).rejects.toMatchObject({
      statusCode: 401,
      message: 'Usuario o contrasena incorrectos',
    });
    expect(mockQuery).not.toHaveBeenCalled();
    expect(mockRecordAudit).not.toHaveBeenCalled();
  });

  it('cambia la firma de la sesion cuando cambia el hash guardado', async () => {
    const anterior = await bcrypt.hash('Tecnico2026!', 12);
    const nuevo = await bcrypt.hash('TecnicoActualizado2026!', 12);

    expect(passwordSignature(anterior)).not.toBe(passwordSignature(nuevo));
  });

  it('devuelve el estado actual del usuario para validar la sesion', async () => {
    const hash = await bcrypt.hash('Tecnico2026!', 12);
    mockQueryOne.mockResolvedValueOnce({
      id_usuario: 2,
      usuario: 'tecnico1',
      nombre_completo: 'Juan Perez',
      rol: 'TECNICO_IT',
      id_departamento: 1,
      activo: false,
      password_hash: hash,
    } as never);

    const session = await getSessionUser(2);

    expect(session).toMatchObject({ activo: false, rol: 'TECNICO_IT' });
    expect(session?.password_hash).toBe(hash);
  });
});
