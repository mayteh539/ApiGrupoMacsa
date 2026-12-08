import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import { env } from '../config/environment';
import { ApiError } from '../shared/errors';

const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const uploadsRoot = path.resolve(process.cwd(), 'uploads');
export const ticketsUploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR);

function ensureDirectory(directory: string): void {
  fs.mkdirSync(directory, { recursive: true });
}

const storage = multer.diskStorage({
  destination(_req, _file, callback) {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const directory = path.join(ticketsUploadDir, String(now.getFullYear()), month);
    ensureDirectory(directory);
    callback(null, directory);
  },
  filename(_req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase() || '.jpg';
    callback(null, `${randomUUID()}${extension}`);
  },
});

export const uploadTicketImage = multer({
  storage,
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 5,
  },
  fileFilter(_req, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(
        new ApiError(
          400,
          `Formato no permitido (${file.mimetype}). Use JPG, PNG o WEBP.`,
          'INVALID_FILE_TYPE',
        ),
      );
      return;
    }
    callback(null, true);
  },
});

export function toPublicUploadPath(filePath: string): string {
  const relative = path.relative(uploadsRoot, filePath).split(path.sep).join('/');
  return `/uploads/${relative}`;
}

export function removeUploadedFile(filePath?: string): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    /* el archivo pudo haber sido eliminado previamente */
  }
}
