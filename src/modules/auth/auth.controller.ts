import type { Request, Response } from 'express';
import type { ChangePasswordDto, LoginDto } from './auth.dto';
import * as authService from './auth.service';

export async function login(req: Request, res: Response): Promise<void> {
  const { usuario, password } = req.validated.body as LoginDto;
  const result = await authService.login(usuario, password);
  res.status(200).json(result);
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await authService.getMe(req.user!.id_usuario);
  res.status(200).json({ user });
}

export async function changePassword(req: Request, res: Response): Promise<void> {
  const { currentPassword, newPassword } = req.validated.body as ChangePasswordDto;
  await authService.changePassword(req.user!.id_usuario, currentPassword, newPassword);
  res.status(204).send();
}

export function logout(_req: Request, res: Response): void {
  res.status(204).send();
}
