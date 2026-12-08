import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ROLES } from '../constants/roles.constant';
import type { AuthUser } from '../types/express';

vi.mock('../config/database', () => ({
  query: vi.fn(),
  queryOne: vi.fn(),
  txQuery: vi.fn(),
  txQueryOne: vi.fn(),
  withTransaction: vi.fn((work: (transaction: unknown) => Promise<unknown>) => work({})),
  sql: {},
}));

import { query, queryOne, txQuery, txQueryOne } from '../config/database';
import * as assets from './assets/assets.service';
import * as empleados from './empleados/empleados.service';
import { buildReportCsv } from './reports/reports.service';
import * as tickets from './tickets/tickets.service';
import * as users from './users/users.service';

vi.mock('./auditoria/auditoria.service', () => ({ recordAudit: vi.fn() }));

const mockQuery = vi.mocked(query);
const mockQueryOne = vi.mocked(queryOne);
const mockTxQuery = vi.mocked(txQuery);
const mockTxQueryOne = vi.mocked(txQueryOne);

const admin: AuthUser = {
  id_usuario: 1,
  usuario: 'admin',
  nombre_completo: 'Administrador',
  rol: ROLES.ADMIN_IT,
  id_departamento: 1,
};

const empleado = {
  id_empleado: 7,
  nombre: 'Laura Hernandez',
  puesto: 'Coordinadora de Produccion',
  area_centro_costo: 'Produccion',
  es_personal_it: false,
  correo: 'laura@macsa.com',
  telefono: null,
  activo: true,
  fecha_creacion: '2026-11-20T10:00:00Z',
  fecha_actualizacion: '2026-11-20T10:00:00Z',
  tiene_usuario: false,
  id_usuario: null,
};

const ticket = {
  id_ticket: 12,
  codigo_ticket: 'TCK-2026-0012',
  asunto: 'Impresora sin respuesta',
  descripcion_problema: 'No imprime',
  estado: 'ABIERTO',
  prioridad: 'MEDIA',
  id_solicitante: 3,
  id_tecnico_asignado: null,
  id_empleado: 7,
  area_centro_costo: 'Produccion',
  id_equipo: 4,
  nombre_equipo: 'Impresora termica',
  id_categoria: 2,
  nombre_categoria: 'Hardware',
  id_departamento: 2,
  nombre_departamento: 'Produccion',
};

beforeEach(() => {
  vi.clearAllMocks();
  mockQuery.mockResolvedValue([] as never);
  mockQueryOne.mockResolvedValue(null as never);
  mockTxQuery.mockResolvedValue([] as never);
  mockTxQueryOne.mockResolvedValue(null as never);
});

describe('empleados service', () => {
  it('filtra el maestro por IT, activo y busqueda', async () => {
    mockQueryOne.mockResolvedValueOnce({ total: 1 } as never);
    mockQuery.mockResolvedValueOnce([empleado] as never);

    const result = await empleados.listEmployees({
      search: 'Laura',
      solo_it: 'false',
      activo: 'true',
      page: 1,
      limit: 20,
    });

    expect(result.data).toHaveLength(1);
    expect(result.data[0].nombre).toBe('Laura Hernandez');
    const sqlText = mockQuery.mock.calls[0][0];
    expect(sqlText).toContain('e.es_personal_it = @solo_it');
    expect(sqlText).toContain('e.activo = @activo');
    expect(mockQuery.mock.calls[0][1]).toMatchObject({
      search: '%Laura%',
      solo_it: false,
      activo: true,
    });
  });

  it('crea un empleado con el flag de IT', async () => {
    mockQueryOne
      .mockResolvedValueOnce({ id_empleado: 7 } as never)
      .mockResolvedValueOnce({ ...empleado, es_personal_it: true } as never);

    const creado = await empleados.createEmployee(
      {
        nombre: 'Diego Morales',
        puesto: 'Tecnico de Soporte',
        area_centro_costo: 'Administracion',
        es_personal_it: true,
      },
      admin,
    );

    expect(creado.es_personal_it).toBe(true);
    const insertCall = mockQueryOne.mock.calls.find(([text]) =>
      text.includes('INSERT INTO dbo.Empleados'),
    );
    expect(insertCall?.[1]).toMatchObject({ es_personal_it: true, activo: true });
  });

  it('edita el flag de IT y da de baja sin borrar el registro', async () => {
    mockQueryOne.mockResolvedValue(empleado as never);

    const editado = await empleados.updateEmployee(7, { es_personal_it: true }, admin);
    expect(editado.id_empleado).toBe(7);
    expect(mockQuery.mock.calls.some(([text]) =>
      text.includes('es_personal_it = @es_personal_it'),
    )).toBe(true);

    await empleados.deactivateEmployee(7, admin);
    expect(mockTxQuery.mock.calls.some(([, text]) => String(text).includes('activo = 0'))).toBe(
      true,
    );
  });
});

describe('catalogo de tecnicos', () => {
  it('solo devuelve usuarios activos del equipo de IT con rol TECNICO_IT', async () => {
    mockQuery.mockResolvedValueOnce([
      { ...empleado, id_usuario: 9, rol: 'TECNICO_IT' },
    ] as never);

    const tecnicos = await users.listTechnicians();

    expect(tecnicos).toHaveLength(1);
    const sqlText = mockQuery.mock.calls[0][0];
    expect(sqlText).toContain("r.nombre_rol = N'TECNICO_IT'");
    expect(sqlText).toContain('u.activo = 1');
    expect(sqlText).toContain('e.es_personal_it = 1');
  });
});

describe('asignacion de tickets', () => {
  it('rechaza tecnicos que no pertenecen al equipo de IT', async () => {
    mockQueryOne.mockImplementation(async (text: string) => {
      if (text.includes('FROM dbo.vw_TicketsDetalle')) return ticket as never;
      return null as never;
    });

    await expect(tickets.assignTicket(admin, 12, { id_tecnico_asignado: 9 }))
      .rejects.toThrow(/equipo de IT/);

    const technicianCall = mockQueryOne.mock.calls.find(([text]) =>
      text.includes('FROM dbo.Usuarios u'),
    );
    expect(technicianCall?.[0]).toContain('e.es_personal_it = 1');
    expect(technicianCall?.[0]).toContain('e.activo = 1');
  });

  it('asigna el ticket cuando el tecnico es activo y de IT', async () => {
    mockQueryOne.mockImplementation(async (text: string) => {
      if (text.includes('FROM dbo.vw_TicketsDetalle')) return ticket as never;
      if (text.includes('FROM dbo.Usuarios u')) {
        return { id_usuario: 9, nombre_completo: 'Diego Morales' } as never;
      }
      return null as never;
    });
    mockTxQueryOne.mockImplementation(async (_transaction: unknown, text: string) => {
      if (text.includes('INSERT INTO dbo.Notificaciones')) {
        return { id_notificacion: 31 } as never;
      }
      if (text.includes('FROM dbo.Notificaciones n')) {
        return {
          id_notificacion: 31,
          id_usuario: 9,
          id_ticket: 12,
          codigo_ticket: ticket.codigo_ticket,
          tipo: 'ESTADO_ACTUALIZADO',
          titulo: 'Ticket TCK-2026-0012 asignado a ti',
          mensaje: 'Impresora sin respuesta',
          leida: false,
          fecha_creacion: '2026-11-20T10:00:00Z',
          fecha_lectura: null,
        } as never;
      }
      return null as never;
    });

    const detalle = await tickets.assignTicket(admin, 12, {
      id_tecnico_asignado: 9,
      observacion: 'Soporte de impresoras',
    });

    expect(detalle.ticket.id_ticket).toBe(12);
    const updateCall = mockTxQuery.mock.calls.find(([, text]) =>
      text.includes('UPDATE dbo.Tickets'),
    );
    expect(updateCall?.[2]).toMatchObject({ id_tecnico_asignado: 9, estado: 'ASIGNADO' });
    expect(mockTxQueryOne).toHaveBeenCalled();

    const notificationCall = mockTxQueryOne.mock.calls.find(([, text]) =>
      text.includes('INSERT INTO dbo.Notificaciones'),
    );
    expect(notificationCall?.[2]).toMatchObject({ id_usuario: 9, id_ticket: 12 });
  });
});

describe('responsable de equipos', () => {
  it('guarda la instantanea del empleado responsable y su centro de costo', async () => {
    mockQueryOne.mockImplementation(async (text: string) => {
      if (text.includes('FROM dbo.Departamentos')) return { id_departamento: 2 } as never;
      if (text.includes('FROM dbo.CategoriasEquipo')) {
        return { id_categoria_equipo: 3 } as never;
      }
      if (text.includes('FROM dbo.Empleados')) {
        return { id_empleado: 7, activo: true, area_centro_costo: 'Produccion' } as never;
      }
      if (text.includes('WHERE codigo_activo')) return null as never;
      if (text.includes('INSERT INTO dbo.Equipos')) return { id_equipo: 4 } as never;
      if (text.includes('FROM dbo.Equipos e')) {
        return {
          id_equipo: 4,
          codigo_activo: 'EQ-004',
          nombre_equipo: 'Impresora termica',
          categoria: 'Impresora',
          id_departamento: 2,
          departamento: 'Produccion',
          id_empleado_responsable: 7,
          empleado_responsable: 'Laura Hernandez',
          area_centro_costo_responsable: 'Produccion',
          estado_operativo: 'OPERATIVO',
          activo: true,
          fecha_ingreso: null,
        } as never;
      }
      return null as never;
    });

    const equipo = await assets.createAsset(
      {
        codigo_activo: 'EQ-004',
        nombre_equipo: 'Impresora termica',
        categoria: 'Impresora',
        id_departamento: 2,
        id_empleado_responsable: 7,
      },
      admin,
    );

    expect(equipo.area_centro_costo_responsable).toBe('Produccion');
    const insertCall = mockQueryOne.mock.calls.find(([text]) =>
      text.includes('INSERT INTO dbo.Equipos'),
    );
    expect(insertCall?.[1]).toMatchObject({
      id_empleado_responsable: 7,
      area_centro_costo_responsable: 'Produccion',
    });
  });

  it('rechaza un responsable inactivo', async () => {
    mockQueryOne.mockImplementation(async (text: string) => {
      if (text.includes('FROM dbo.Departamentos')) return { id_departamento: 2 } as never;
      if (text.includes('FROM dbo.CategoriasEquipo')) {
        return { id_categoria_equipo: 3 } as never;
      }
      if (text.includes('FROM dbo.Empleados')) {
        return { id_empleado: 7, activo: false, area_centro_costo: 'Produccion' } as never;
      }
      return null as never;
    });

    await expect(
      assets.createAsset(
        {
          codigo_activo: 'EQ-005',
          nombre_equipo: 'Laptop',
          categoria: 'Laptop',
          id_departamento: 2,
          id_empleado_responsable: 7,
        },
        admin,
      ),
    ).rejects.toThrow(/inactivo/);
  });
});

describe('informe CSV', () => {
  it('incluye el detalle de empleado y centro de costo por ticket', async () => {
    mockQueryOne.mockImplementation(async (text: string) => {
      if (text.includes('total_tickets')) {
        return {
          total_tickets: 1,
          abiertos: 1,
          asignados: 0,
          en_proceso: 0,
          resueltos: 0,
          cerrados: 0,
          cancelados: 0,
          creados_hoy: 1,
          creados_semana: 1,
          creados_mes: 1,
          promedio_minutos_resolucion: null,
          promedio_satisfaccion: null,
          total_encuestas: 0,
          pendientes_encuesta: 0,
        } as never;
      }
      if (text.includes('vw_SatisfaccionResumen')) {
        return {
          total_encuestas: 0,
          promedio_satisfaccion: null,
          solucionados: 0,
          no_solucionados: 0,
        } as never;
      }
      return null as never;
    });
    mockQuery.mockImplementation(async (text: string) => {
      if (text.includes('vw_TicketsDetalle')) {
        return [
          {
            codigo_ticket: 'TCK-2026-0012',
            fecha_creacion: '2026-11-20T10:00:00Z',
            asunto: 'Impresora sin respuesta',
            estado: 'ABIERTO',
            empleado: 'Laura Hernandez',
            area_centro_costo: 'Produccion',
            empleado_equipo: 'Mario Lopez',
            area_centro_costo_equipo: 'Produccion',
          },
        ] as never;
      }
      return [] as never;
    });

    const csv = await buildReportCsv();

    expect(csv).toContain('TRAZABILIDAD POR EMPLEADO');
    expect(csv).toContain('TCK-2026-0012');
    expect(csv).toContain('Laura Hernandez');
    expect(csv).toContain('Area / Centro de costo');
  });
});
