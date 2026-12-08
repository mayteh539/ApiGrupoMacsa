import type { Request, Response } from 'express';
import type { CreateUserDto, ListUsersQuery, UpdateUserDto } from './users.dto';
import * as usersService from './users.service';

export async function list(req: Request, res: Response): Promise<void> {
  const result = await usersService.listUsers(req.validated.query as ListUsersQuery);
  res.status(200).json(result);
}

export async function getById(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const user = await usersService.getUserById(id);
  res.status(200).json({ user });
}

export async function create(req: Request, res: Response): Promise<void> {
  const user = await usersService.createUser(
    req.validated.body as CreateUserDto,
    req.user!,
  );
  res.status(201).json({ user });
}

export async function update(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const user = await usersService.updateUser(
    id,
    req.validated.body as UpdateUserDto,
    req.user!,
  );
  res.status(200).json({ user });
}

export async function roles(_req: Request, res: Response): Promise<void> {
  const data = await usersService.listRoles();
  res.status(200).json({ data });
}

export async function technicians(_req: Request, res: Response): Promise<void> {
  const data = await usersService.listTechnicians();
  res.status(200).json({ data });
}
