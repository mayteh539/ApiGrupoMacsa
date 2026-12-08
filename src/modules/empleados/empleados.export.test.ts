import { describe, expect, it } from 'vitest';

import { AUDIT_ACTIONS } from '../auditoria/auditoria.constants';
import {
  buildEmployeeExportDetail,
  buildEmployeesPdf,
  buildEmployeesXlsx,
  describeEmployeeFilters,
  type Employee,
} from './empleados.service';

const empleado: Employee = {
  id_empleado: 1,
  nombre: 'Laura Hernandez',
  puesto: 'Coordinadora',
  area_centro_costo: 'Administracion',
  es_personal_it: false,
  correo: 'laura@macsa.test',
  telefono: '50499990000',
  activo: true,
  fecha_creacion: '2026-01-01T00:00:00',
  fecha_actualizacion: '2026-01-01T00:00:00',
  tiene_usuario: true,
  id_usuario: 1,
};

describe('exportación de empleados', () => {
  it('describe los filtros activos en texto legible', () => {
    expect(
      describeEmployeeFilters({
        search: 'Laura',
        solo_it: 'true',
        activo: 'true',
      }),
    ).toEqual([
      'Búsqueda: "Laura"',
      'Tipo: Personal IT',
      'Estado: Activos',
    ]);
    expect(describeEmployeeFilters({})).toEqual(['Todos los empleados']);
  });

  it('incluye los filtros y el total en el detalle de auditoría', () => {
    const detalle = buildEmployeeExportDetail({ activo: 'true' }, 7);
    expect(detalle).toContain('Estado: Activos');
    expect(detalle).toContain('Registros descargados: 7');
  });

  it('registra acciones de auditoría distintas para PDF y Excel', () => {
    expect(AUDIT_ACTIONS.EXPORTAR_EMPLEADOS_PDF).toBe('EXPORTAR_EMPLEADOS_PDF');
    expect(AUDIT_ACTIONS.EXPORTAR_EMPLEADOS_XLSX).toBe('EXPORTAR_EMPLEADOS_XLSX');
  });

  it('genera bytes reales de PDF y XLSX', async () => {
    const pdf = await buildEmployeesPdf([empleado], { activo: 'true' });
    const xlsx = await buildEmployeesXlsx([empleado], { activo: 'true' });

    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    expect(xlsx.subarray(0, 2).toString()).toBe('PK');
  });
});
