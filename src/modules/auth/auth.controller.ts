import type { Request, Response } from 'express';
import type { ChangePasswordDto, LoginDto, LoginHistoryQuery, UpdateProfileDto } from './auth.dto';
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

export async function loginHistory(req: Request, res: Response): Promise<void> {
  const { limit } = req.validated.query as LoginHistoryQuery;
  const data = await authService.getLoginHistory(
    req.user!.id_usuario,
    limit ?? 10,
  );
  res.status(200).json({ data });
}

export async function updateProfile(req: Request, res: Response): Promise<void> {
  const { nombre_completo } = req.validated.body as UpdateProfileDto;
  const user = await authService.updateProfile(
    req.user!.id_usuario,
    nombre_completo,
    req.user!,
  );
  res.status(200).json({ user });
}

export async function changePassword(req: Request, res: Response): Promise<void> {
  const { currentPassword, newPassword } = req.validated.body as ChangePasswordDto;
  await authService.changePassword(
    req.user!.id_usuario,
    currentPassword,
    newPassword,
    req.user!,
  );
  res.status(204).send();
}

export async function logout(req: Request, res: Response): Promise<void> {
  await authService.recordLogout(req.user!);
  res.status(204).send();
}
