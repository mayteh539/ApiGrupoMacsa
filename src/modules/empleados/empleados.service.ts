import fs from 'node:fs';
import path from 'node:path';

import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

import { query, queryOne, txQuery, withTransaction } from '../../config/database';
import { ApiError } from '../../shared/errors';
import { getPagination, paginated, type PaginatedResult } from '../../shared/pagination';
import type { AuthUser } from '../../types/express';
import { AUDIT_ACTIONS, AUDIT_ENTITIES } from '../auditoria/auditoria.constants';
import { recordAudit } from '../auditoria/auditoria.service';
import type {
  CreateEmployeeDto,
  ExportEmployeesQuery,
  ListEmployeesQuery,
  UpdateEmployeeDto,
} from './empleados.dto';

export interface Employee {
  id_empleado: number;
  nombre: string;
  puesto: string;
  area_centro_costo: string;
  es_personal_it: boolean;
  correo: string | null;
  telefono: string | null;
  activo: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
  tiene_usuario: boolean;
  id_usuario: number | null;
}

type EmployeeRow = Employee;

const BASE_SELECT = `
  SELECT e.id_empleado, e.nombre, e.puesto, e.area_centro_costo,
         e.es_personal_it, e.correo, e.telefono, e.activo,
         e.fecha_creacion, e.fecha_actualizacion,
         CASE WHEN u.id_usuario IS NULL THEN 0 ELSE 1 END AS tiene_usuario,
         u.id_usuario
    FROM dbo.Empleados e
    LEFT JOIN dbo.Usuarios u ON u.id_empleado = e.id_empleado
`;

type EmployeeQueryParams = ListEmployeesQuery | ExportEmployeesQuery;

function buildEmployeeWhere(params: EmployeeQueryParams): {
  where: string;
  values: Record<string, unknown>;
} {
  const conditions: string[] = ['1 = 1'];
  const values: Record<string, unknown> = {};

  if (params.search) {
    conditions.push(
      '(e.nombre LIKE @search OR e.puesto LIKE @search OR e.area_centro_costo LIKE @search)',
    );
    values.search = `%${params.search}%`;
  }
  if (params.solo_it !== undefined) {
    conditions.push('e.es_personal_it = @solo_it');
    values.solo_it = params.solo_it === 'true';
  }
  if (params.activo !== undefined) {
    conditions.push('e.activo = @activo');
    values.activo = params.activo === 'true';
  }
  if (params.sin_usuario !== undefined) {
    conditions.push(
      params.sin_usuario === 'true'
        ? 'u.id_usuario IS NULL'
        : 'u.id_usuario IS NOT NULL',
    );
  }

  return { where: conditions.join(' AND '), values };
}

export async function listEmployees(
  params: ListEmployeesQuery,
): Promise<PaginatedResult<Employee>> {
  const pagination = getPagination(params as Record<string, unknown>);
  const { where, values } = buildEmployeeWhere(params);
  values.offset = pagination.offset;
  values.limit = pagination.limit;

  const countRow = await queryOne<{ total: number }>(
    `SELECT COUNT(*) AS total
       FROM dbo.Empleados e
       LEFT JOIN dbo.Usuarios u ON u.id_empleado = e.id_empleado
      WHERE ${where}`,
    values,
  );
  const rows = await query<EmployeeRow>(
    `${BASE_SELECT} WHERE ${where} ORDER BY e.nombre OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    values,
  );

  return paginated(rows, countRow?.total ?? 0, pagination);
}

/** Todos los empleados que coinciden con los filtros, sin paginacion. */
export async function listEmployeesForExport(
  params: ExportEmployeesQuery,
): Promise<Employee[]> {
  const { where, values } = buildEmployeeWhere(params);
  return query<EmployeeRow>(
    `${BASE_SELECT} WHERE ${where} ORDER BY e.nombre`,
    values,
  );
}

/** Descripcion legible de los filtros, reutilizada en PDF, Excel y auditoria. */
export function describeEmployeeFilters(params: EmployeeQueryParams): string[] {
  const filtros: string[] = [];
  if (params.search?.trim()) {
    filtros.push(`Búsqueda: "${params.search.trim()}"`);
  }
  if (params.solo_it !== undefined) {
    filtros.push(
      params.solo_it === 'true' ? 'Tipo: Personal IT' : 'Tipo: Empleados generales',
    );
  }
  if (params.activo !== undefined) {
    filtros.push(params.activo === 'true' ? 'Estado: Activos' : 'Estado: Inactivos');
  }
  if (params.sin_usuario !== undefined) {
    filtros.push(
      params.sin_usuario === 'true'
        ? 'Cuenta: Sin usuario'
        : 'Cuenta: Con usuario',
    );
  }
  return filtros.length > 0 ? filtros : ['Todos los empleados'];
}

export function buildEmployeeExportDetail(
  params: EmployeeQueryParams,
  total: number,
): string {
  return `Filtros: ${describeEmployeeFilters(params).join('; ')}. Registros descargados: ${total}.`;
}

/** Catalogo para el formulario de alta de usuarios: empleados sin cuenta. */
const LOGO_PATH = path.resolve(process.cwd(), 'assets', 'images', 'Grupomacsa.png');
const PDF_MARGIN = 40;
const PDF_RIGHT = 555;
const PDF_BOTTOM = 790;
const COLUMNAS_EXPORT = [
  { titulo: 'Empleado', ancho: 110 },
  { titulo: 'Puesto', ancho: 92 },
  { titulo: 'Área / Centro de Costo', ancho: 125 },
  { titulo: 'Tipo', ancho: 55 },
  { titulo: 'Estado', ancho: 50 },
  { titulo: 'Correo', ancho: 83 },
] as const;

function fechaEmision(): string {
  return new Intl.DateTimeFormat('es-HN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

function valoresFila(item: Employee): string[] {
  return [
    item.nombre,
    item.puesto,
    item.area_centro_costo,
    item.es_personal_it ? 'IT' : 'General',
    item.activo ? 'Activo' : 'Inactivo',
    item.correo ?? '—',
  ];
}

function drawPdfHeader(
  doc: PDFKit.PDFDocument,
  params: EmployeeQueryParams,
  generatedBy: string,
  continuacion = false,
): void {
  doc.save();
  if (fs.existsSync(LOGO_PATH)) {
    doc.image(LOGO_PATH, PDF_MARGIN, 30, {
      fit: [105, 38],
    });
  } else {
    doc
      .font('Helvetica-Bold')
      .fontSize(16)
      .fillColor('#0F3D5E')
      .text('GRUPO MACSA', PDF_MARGIN, 34);
  }

  doc
    .font('Helvetica-Bold')
    .fontSize(15)
    .fillColor('#0F3D5E')
    .text(
      continuacion ? 'Listado de Empleados (cont.)' : 'Listado de Empleados',
      155,
      34,
      { width: 400, align: 'right' },
    );
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#64748B')
    .text('Grupo Macsa · Reporte formal', 155, 55, {
      width: 400,
      align: 'right',
    });
  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#64748B')
    .text(`Emitido por: ${generatedBy}`, 155, 66, {
      width: 400,
      align: 'right',
    });
  doc
    .moveTo(PDF_MARGIN, 82)
    .lineTo(PDF_RIGHT, 82)
    .strokeColor('#E2E8F0')
    .lineWidth(1)
    .stroke();
  doc.restore();

  doc.y = 96;
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#191C1E')
    .text(`Fecha de emisión: ${fechaEmision()}`, PDF_MARGIN, doc.y, {
      width: 515,
    });
  doc
    .fontSize(8)
    .fillColor('#64748B')
    .text(
      `Filtros aplicados: ${describeEmployeeFilters(params).join(' · ')}`,
      PDF_MARGIN,
      doc.y + 2,
      { width: 515 },
    );
  doc.y += 18;
}

function drawPdfTableHeader(doc: PDFKit.PDFDocument): void {
  const y = doc.y;
  doc.rect(PDF_MARGIN, y, 515, 24).fillColor('#F8FAFC').fill();
  doc
    .rect(PDF_MARGIN, y, 515, 24)
    .strokeColor('#E2E8F0')
    .lineWidth(0.5)
    .stroke();

  let x = PDF_MARGIN;
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#64748B');
  for (const columna of COLUMNAS_EXPORT) {
    doc.text(columna.titulo, x + 4, y + 7, {
      width: columna.ancho - 8,
      height: 12,
      ellipsis: true,
    });
    x += columna.ancho;
  }
  doc.y = y + 24;
}

export function buildEmployeesPdf(
  items: Employee[],
  params: EmployeeQueryParams,
  generatedBy = 'Usuario del sistema',
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: PDF_MARGIN,
      info: {
        Title: 'Listado de Empleados - Grupo Macsa',
        Author: 'Grupo Macsa',
        Subject: 'Reporte de empleados filtrados',
      },
    });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    drawPdfHeader(doc, params, generatedBy);
    drawPdfTableHeader(doc);

    items.forEach((item, index) => {
      const valores = valoresFila(item);
      doc.font('Helvetica').fontSize(8);
      const alturas = COLUMNAS_EXPORT.map((columna, i) =>
        doc.heightOfString(valores[i], {
          width: columna.ancho - 8,
          lineGap: 1,
        }),
      );
      const alto = Math.max(20, ...alturas) + 10;

      if (doc.y + alto > PDF_BOTTOM) {
        doc.addPage();
        drawPdfHeader(doc, params, generatedBy, true);
        drawPdfTableHeader(doc);
      }

      const y = doc.y;
      if (index % 2 === 1) {
        doc.rect(PDF_MARGIN, y, 515, alto).fillColor('#F8FAFC').fill();
      }

      let x = PDF_MARGIN;
      doc.font('Helvetica').fontSize(8).fillColor('#191C1E');
      COLUMNAS_EXPORT.forEach((columna, i) => {
        doc.text(valores[i], x + 4, y + 5, {
          width: columna.ancho - 8,
          lineGap: 1,
        });
        x += columna.ancho;
      });
      doc
        .rect(PDF_MARGIN, y, 515, alto)
        .strokeColor('#E2E8F0')
        .lineWidth(0.5)
        .stroke();
      doc.y = y + alto;
    });

    if (doc.y + 24 > PDF_BOTTOM) {
      doc.addPage();
      drawPdfHeader(doc, params, generatedBy, true);
    }
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#0F3D5E')
      .text(`Total de empleados: ${items.length}`, PDF_MARGIN, doc.y + 10, {
        width: 515,
        align: 'right',
      });

    doc.end();
  });
}

export async function buildEmployeesXlsx(
  items: Employee[],
  params: EmployeeQueryParams,
  generatedBy = 'Usuario del sistema',
): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Grupo Macsa';
  libro.created = new Date();
  libro.title = 'Listado de Empleados';

  const hoja = libro.addWorksheet('Empleados', {
    views: [{ state: 'frozen', ySplit: 5, topLeftCell: 'A6' }],
  });

  const estiloFondo = (argb: string) => ({
    type: 'pattern' as const,
    pattern: 'solid' as const,
    fgColor: { argb },
  });

  hoja.mergeCells('A1:F1');
  for (let col = 1; col <= 6; col += 1) {
    const celda = hoja.getCell(1, col);
    celda.fill = estiloFondo('FF0F3D5E');
  }
  const titulo = hoja.getCell('A1');
  titulo.value = 'LISTADO DE EMPLEADOS · GRUPO MACSA';
  titulo.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  titulo.alignment = { vertical: 'middle', horizontal: 'left' };
  hoja.getRow(1).height = 30;

  hoja.mergeCells('A2:F2');
  hoja.getCell('A2').value =
    `Fecha de emisión: ${fechaEmision()} · Emitido por: ${generatedBy}`;
  hoja.getCell('A2').font = { size: 10, color: { argb: 'FF64748B' } };
  hoja.mergeCells('A3:F3');
  hoja.getCell('A3').value =
    `Filtros aplicados: ${describeEmployeeFilters(params).join(' · ')}`;
  hoja.getCell('A3').font = { size: 10, color: { argb: 'FF64748B' } };
  hoja.addRow([]);

  const cabecera = hoja.addRow([
    'Empleado',
    'Puesto',
    'Área / Centro de Costo',
    'Tipo',
    'Estado',
    'Correo',
  ]);
  cabecera.height = 24;
  cabecera.eachCell((celda) => {
    celda.fill = estiloFondo('FF0F3D5E');
    celda.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
    celda.alignment = { vertical: 'middle' };
  });

  items.forEach((item, index) => {
    const fila = hoja.addRow(valoresFila(item));
    fila.height = 20;
    fila.eachCell((celda) => {
      celda.font = { size: 10, color: { argb: 'FF191C1E' } };
      celda.alignment = { vertical: 'middle', wrapText: false };
      celda.border = {
        bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } },
      };
      if (index % 2 === 1) celda.fill = estiloFondo('FFF8FAFC');
    });
  });

  hoja.autoFilter = {
    from: 'A5',
    to: `F${5 + items.length}`,
  };

  hoja.addRow([]);
  const total = hoja.addRow(['Total de empleados', items.length]);
  total.getCell(1).font = { bold: true, color: { argb: 'FF0F3D5E' } };
  total.getCell(2).font = { bold: true, color: { argb: 'FF0F3D5E' } };

  [110, 92, 125, 55, 50, 83].forEach((ancho, index) => {
    hoja.getColumn(index + 1).width = ancho / 7;
  });

  const buffer = await libro.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function listForUser(): Promise<Employee[]> {
  return query<EmployeeRow>(
    `${BASE_SELECT}
      WHERE e.activo = 1 AND u.id_usuario IS NULL
      ORDER BY e.es_personal_it DESC, e.nombre`,
  );
}

export async function getEmployeeById(idEmpleado: number): Promise<Employee> {
  const row = await queryOne<EmployeeRow>(
    `${BASE_SELECT} WHERE e.id_empleado = @id_empleado`,
    { id_empleado: idEmpleado },
  );
  if (!row) throw ApiError.notFound('Empleado no encontrado');
  return row;
}

export async function createEmployee(
  dto: CreateEmployeeDto,
  actor: AuthUser,
): Promise<Employee> {
  const correo = dto.correo?.trim() || null;
  if (correo) {
    const duplicate = await queryOne<{ id_empleado: number }>(
      'SELECT id_empleado FROM dbo.Empleados WHERE correo = @correo',
      { correo },
    );
    if (duplicate) throw ApiError.conflict('Ya existe un empleado con ese correo');
  }

  const inserted = await queryOne<{ id_empleado: number }>(
    `INSERT INTO dbo.Empleados
       (nombre, puesto, area_centro_costo, es_personal_it, correo, telefono, activo)
     VALUES
       (@nombre, @puesto, @area_centro_costo, @es_personal_it, @correo, @telefono, @activo);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_empleado;`,
    {
      nombre: dto.nombre,
      puesto: dto.puesto,
      area_centro_costo: dto.area_centro_costo,
      es_personal_it: dto.es_personal_it ?? false,
      correo,
      telefono: dto.telefono?.trim() || null,
      activo: dto.activo ?? true,
    },
  );

  const employee = await getEmployeeById(inserted!.id_empleado);
  await recordAudit({
    entidad: AUDIT_ENTITIES.EMPLEADO,
    registroId: employee.id_empleado,
    accion: AUDIT_ACTIONS.CREAR,
    actor,
    resumenDatos: { registro: employee },
  });
  return employee;
}

export async function updateEmployee(
  idEmpleado: number,
  dto: UpdateEmployeeDto,
  actor: AuthUser,
): Promise<Employee> {
  const anterior = await getEmployeeById(idEmpleado);

  const sets: string[] = [];
  const values: Record<string, unknown> = { id_empleado: idEmpleado };

  const fields: Array<keyof UpdateEmployeeDto> = [
    'nombre',
    'puesto',
    'area_centro_costo',
    'es_personal_it',
    'correo',
    'telefono',
    'activo',
  ];
  for (const field of fields) {
    if (dto[field] !== undefined) {
      sets.push(`${field} = @${field}`);
      values[field] = dto[field];
    }
  }

  if (sets.length === 0) throw ApiError.badRequest('No se recibieron cambios para aplicar');

  if (values.correo) {
    const duplicate = await queryOne<{ id_empleado: number }>(
      'SELECT id_empleado FROM dbo.Empleados WHERE correo = @correo AND id_empleado <> @id_empleado',
      values,
    );
    if (duplicate) throw ApiError.conflict('Ya existe otro empleado con ese correo');
  }

  sets.push('fecha_actualizacion = SYSDATETIME()');
  await query(
    `UPDATE dbo.Empleados SET ${sets.join(', ')} WHERE id_empleado = @id_empleado`,
    values,
  );

  const actualizado = await getEmployeeById(idEmpleado);
  const cambioEstado = dto.activo !== undefined && dto.activo !== anterior.activo;
  await recordAudit({
    entidad: AUDIT_ENTITIES.EMPLEADO,
    registroId: idEmpleado,
    accion: cambioEstado ? AUDIT_ACTIONS.CAMBIAR_ESTADO : AUDIT_ACTIONS.ACTUALIZAR,
    actor,
    resumenDatos: { anterior, actualizado, cambios: dto },
  });
  return actualizado;
}

/** Baja logica: se conserva la trazabilidad aunque la persona deje la empresa. */
export async function deactivateEmployee(
  idEmpleado: number,
  actor: AuthUser,
): Promise<Employee> {
  const anterior = await getEmployeeById(idEmpleado);

  await withTransaction(async (transaction) => {
    // El snapshot se guarda primero: la auditoria no depende de que la baja
    // logica termine bien, y la tabla no tiene FK hacia Empleados.
    await recordAudit(
      {
        entidad: AUDIT_ENTITIES.EMPLEADO,
        registroId: idEmpleado,
        accion: AUDIT_ACTIONS.ELIMINAR,
        actor,
        resumenDatos: { registro: anterior, motivo: 'Baja logica del empleado' },
      },
      transaction,
    );

    await txQuery(
      transaction,
      `UPDATE dbo.Empleados
          SET activo = 0, fecha_actualizacion = SYSDATETIME()
        WHERE id_empleado = @id_empleado`,
      { id_empleado: idEmpleado },
    );
  });

  return getEmployeeById(idEmpleado);
}
