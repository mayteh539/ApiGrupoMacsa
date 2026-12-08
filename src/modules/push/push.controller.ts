import type { Request, Response } from 'express';
import type { PushTokenInput, RegisterPushTokenInput } from './push.dto';
import * as pushService from './push.service';

export async function registerToken(req: Request, res: Response): Promise<void> {
  const { token, plataforma } = req.validated.body as RegisterPushTokenInput;
  await pushService.registerPushToken(req.user!.id_usuario, token, plataforma);
  res.status(201).json({ registrado: true, plataforma });
}

export async function removeToken(req: Request, res: Response): Promise<void> {
  const { token } = req.validated.body as PushTokenInput;
  await pushService.unregisterPushToken(req.user!.id_usuario, token);
  res.status(200).json({ eliminado: true });
}
