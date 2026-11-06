import type { Request, Response } from 'express';
import { ROLES } from '../../constants/roles.constant';
import type { CreateAssetDto, ListAssetsQuery, UpdateAssetDto } from './assets.dto';
import * as assetsService from './assets.service';

export async function list(req: Request, res: Response): Promise<void> {
  const onlyActive = req.user?.rol === ROLES.SOLICITANTE;
  const result = await assetsService.listAssets(req.validated.query as ListAssetsQuery, onlyActive);
  res.status(200).json(result);
}

export async function getById(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const asset = await assetsService.getAssetById(id);
  res.status(200).json({ asset });
}

export async function create(req: Request, res: Response): Promise<void> {
  const asset = await assetsService.createAsset(req.validated.body as CreateAssetDto);
  res.status(201).json({ asset });
}

export async function update(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const asset = await assetsService.updateAsset(id, req.validated.body as UpdateAssetDto);
  res.status(200).json({ asset });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  await assetsService.deactivateAsset(id);
  res.status(204).send();
}
