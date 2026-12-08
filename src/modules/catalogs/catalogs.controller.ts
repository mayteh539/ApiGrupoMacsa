import type { Request, Response } from 'express';
import type {
  CreateCategoryDto,
  CreateDepartmentDto,
  UpdateCategoryDto,
  UpdateDepartmentDto,
} from './catalogs.dto';
import * as catalogsService from './catalogs.service';

export async function getTicketCatalog(_req: Request, res: Response): Promise<void> {
  const data = await catalogsService.getTicketCatalog();
  res.status(200).json({ data });
}

export async function listDepartments(req: Request, res: Response): Promise<void> {
  const onlyActive = req.query.activo !== 'false';
  const data = await catalogsService.listDepartments(onlyActive);
  res.status(200).json({ data });
}

export async function createDepartment(req: Request, res: Response): Promise<void> {
  const department = await catalogsService.createDepartment(
    req.validated.body as CreateDepartmentDto,
    req.user!,
  );
  res.status(201).json({ department });
}

export async function updateDepartment(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const department = await catalogsService.updateDepartment(
    id,
    req.validated.body as UpdateDepartmentDto,
    req.user!,
  );
  res.status(200).json({ department });
}

export async function listCategories(req: Request, res: Response): Promise<void> {
  const onlyActive = req.query.activo !== 'false';
  const data = await catalogsService.listCategories(onlyActive);
  res.status(200).json({ data });
}

export async function createCategory(req: Request, res: Response): Promise<void> {
  const category = await catalogsService.createCategory(
    req.validated.body as CreateCategoryDto,
    req.user!,
  );
  res.status(201).json({ category });
}

export async function updateCategory(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const category = await catalogsService.updateCategory(
    id,
    req.validated.body as UpdateCategoryDto,
    req.user!,
  );
  res.status(200).json({ category });
}
