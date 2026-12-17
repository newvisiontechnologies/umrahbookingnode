import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { config } from '../config.js';
import { badRequest } from './errors.js';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

/**
 * Uploads (receipts, passports, CNICs) are private: they are saved outside the
 * public folder and opened only through authorised routes.
 */
export function uploader(folder: string) {
  const dir = path.resolve(config.uploadDir, folder);
  fs.mkdirSync(dir, { recursive: true });
  return multer({
    storage: multer.diskStorage({
      destination: dir,
      filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase().slice(0, 6)}`),
    }),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => (ALLOWED.has(file.mimetype) ? cb(null, true) : cb(badRequest('Only JPG, PNG, WEBP or PDF files'))),
  });
}

export function storedPath(folder: string, file?: Express.Multer.File): string | undefined {
  return file ? `${folder}/${file.filename}` : undefined;
}
