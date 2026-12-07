import type { Request, Response } from 'express';
import type {
  CreateEmployeeDto,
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
  );
  res.status(201).json({ empleado });
}

export async function update(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const empleado = await empleadosService.updateEmployee(
    id,
    req.validated.body as UpdateEmployeeDto,
  );
  res.status(200).json({ empleado });
}

export async function deactivate(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const empleado = await empleadosService.deactivateEmployee(id);
  res.status(200).json({ empleado });
}
