import type { Request, Response } from 'express';

import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
} from '../auditoria/auditoria.constants';
import { recordAudit } from '../auditoria/auditoria.service';
import type {
  CreateEmployeeDto,
  ExportEmployeesQuery,
  ListEmployeesQuery,
  UpdateEmployeeDto,
} from './empleados.dto';
import * as empleadosService from './empleados.service';

export async function list(req: Request, res: Response): Promise<void> {
  const result = await empleadosService.listEmployees(
    req.validated.query as ListEmployeesQuery,
  );
  res.status(200).json(result);
}

async function registrarExportacion(
  req: Request,
  formato: 'PDF' | 'XLSX',
  filtros: ExportEmployeesQuery,
  total: number,
  nombreArchivo: string,
): Promise<void> {
  // registro_id no aplica a un listado; se usa 0 y el contexto real va en el resumen.
  await recordAudit({
    entidad: AUDIT_ENTITIES.EMPLEADO,
    registroId: 0,
    accion:
      formato === 'PDF'
        ? AUDIT_ACTIONS.EXPORTAR_EMPLEADOS_PDF
        : AUDIT_ACTIONS.EXPORTAR_EMPLEADOS_XLSX,
    actor: req.user!,
    resumenDatos: {
      formato,
      detalle: empleadosService.buildEmployeeExportDetail(filtros, total),
      registros_descargados: total,
      nombre_archivo: nombreArchivo,
      filtros: {
        busqueda: filtros.search?.trim() || 'Ninguno',
        tipo:
          filtros.solo_it === undefined
            ? 'Todos'
            : filtros.solo_it === 'true'
              ? 'Personal IT'
              : 'Empleados generales',
        estado:
          filtros.activo === undefined
            ? 'Todos'
            : filtros.activo === 'true'
              ? 'Activos'
              : 'Inactivos',
      },
    },
  });
}

export async function exportPdf(req: Request, res: Response): Promise<void> {
  const filtros = req.validated.query as ExportEmployeesQuery;
  const items = await empleadosService.listEmployeesForExport(filtros);
  const bytes = await empleadosService.buildEmployeesPdf(
    items,
    filtros,
    req.user!.nombre_completo,
  );
  const nombreArchivo = `empleados_${new Date().toISOString().slice(0, 10)}.pdf`;

  // Se audita antes de enviar los bytes para que un fallo no deje una descarga sin registro.
  await registrarExportacion(req, 'PDF', filtros, items.length, nombreArchivo);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${nombreArchivo}"`,
  );
  res.status(200).send(bytes);
}

export async function exportXlsx(req: Request, res: Response): Promise<void> {
  const filtros = req.validated.query as ExportEmployeesQuery;
  const items = await empleadosService.listEmployeesForExport(filtros);
  const bytes = await empleadosService.buildEmployeesXlsx(
    items,
    filtros,
    req.user!.nombre_completo,
  );
  const nombreArchivo = `empleados_${new Date().toISOString().slice(0, 10)}.xlsx`;

  await registrarExportacion(req, 'XLSX', filtros, items.length, nombreArchivo);

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${nombreArchivo}"`,
  );
  res.status(200).send(bytes);
}

export async function listForUser(_req: Request, res: Response): Promise<void> {
  const data = await empleadosService.listForUser();
  res.status(200).json({ data });
}

export async function getById(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const empleado = await empleadosService.getEmployeeById(id);
  res.status(200).json({ empleado });
}

export async function create(req: Request, res: Response): Promise<void> {
  const empleado = await empleadosService.createEmployee(
    req.validated.body as CreateEmployeeDto,
    req.user!,
  );
  res.status(201).json({ empleado });
}

export async function update(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const empleado = await empleadosService.updateEmployee(
    id,
    req.validated.body as UpdateEmployeeDto,
    req.user!,
  );
  res.status(200).json({ empleado });
}

export async function deactivate(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const empleado = await empleadosService.deactivateEmployee(id, req.user!);
  res.status(200).json({ empleado });
}
