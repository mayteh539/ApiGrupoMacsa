import type { Request, Response } from 'express';
import type { ListNotificationsQuery } from './notifications.dto';
import * as notificationsService from './notifications.service';

export async function list(req: Request, res: Response): Promise<void> {
  const { limit } = req.validated.query as ListNotificationsQuery;
  const result = await notificationsService.listNotifications(req.user!.id_usuario, limit);
  res.status(200).json(result);
}

export async function markAsRead(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const notification = await notificationsService.markNotificationAsRead(req.user!.id_usuario, id);
  res.status(200).json(notification);
}

export async function markAllAsRead(req: Request, res: Response): Promise<void> {
  const affected = await notificationsService.markAllNotificationsAsRead(req.user!.id_usuario);
  res.status(200).json({ afectadas: affected });
}
