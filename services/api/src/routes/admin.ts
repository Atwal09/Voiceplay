import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { many, one } from '../db/index.js';
import { requireAuth } from '../lib/auth.js';
import { ApiError, asyncHandler } from '../lib/http.js';
import { parseAsync, uuidSchema, validate } from '../lib/validate.js';
import { clearConfigCache } from './config.js';

const router = Router();

/* ------------------------------ access ----------------------------- */
// Every route here is for staff: the account's role is read fresh from the auth user cache.
router.use(requireAuth);
const adminOnly = (req: Request, _res: Response, next: NextFunction) => {
  if (!['admin', 'superadmin'].includes(req.user!.role)) {
    next(ApiError.forbidden('This area is restricted to administrators', 'admin_only'));
    return;
  }
  next();
};
router.use(adminOnly);

/* ------------------------------ banners ---------------------------- */
const BANNER_COLUMNS = 'id, title, subtitle, image_url, action_type, action_value, sort_order, is_active, start_at, end_at';
const BANNER_SELECT = `select ${BANNER_COLUMNS} from banners`;

async function audit(req: { user?: { id: string }; ip?: string }, action: string, targetType: string, targetId: string, meta: Record<string, unknown> = {}) {
  await one(
    'insert into audit_logs (id, actor_id, action, target_type, target_id, meta, ip) values ($1, $2, $3, $4, $5, $6, $7)',
    [crypto.randomUUID(), req.user?.id ?? null, action, targetType, targetId, JSON.stringify(meta), req.ip ?? null],
  );
}

const toBanner = (b: Record<string, unknown>) => ({
  id: b.id,
  title: b.title,
  subtitle: b.subtitle,
  imageUrl: b.image_url ?? null,
  actionType: b.action_type ?? null,
  actionValue: b.action_value ?? null,
  sortOrder: b.sort_order,
  isActive: b.is_active,
  startAt: b.start_at ? new Date(b.start_at as string).toISOString() : null,
  endAt: b.end_at ? new Date(b.end_at as string).toISOString() : null,
  // A banner is shown in the app only while it is active, in date and has an image.
  visible: Boolean(b.is_active && b.image_url && (!b.start_at || new Date(b.start_at as string) <= new Date()) && (!b.end_at || new Date(b.end_at as string) > new Date())),
});

const isoOrNull = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Enter a valid date')
  .transform((v) => new Date(v).toISOString())
  .nullable();

const bannerFields = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(80, 'Title must be at most 80 characters'),
  subtitle: z.string().trim().max(160, 'Subtitle must be at most 160 characters').optional().default(''),
  actionType: z.enum(['tab']).nullable().optional().default(null),
  actionValue: z.string().trim().max(80).nullable().optional().default(null),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
  isActive: z.boolean().optional().default(true),
  startAt: isoOrNull.optional().default(null),
  endAt: isoOrNull.optional().default(null),
});

const bannerPatch = bannerFields.partial();
const idParams = z.object({ id: uuidSchema });

async function loadBanner(id: string) {
  const row = await one<Record<string, unknown>>(`${BANNER_SELECT} where id = $1`, [id]);
  if (!row) throw ApiError.notFound('Banner not found', 'banner_not_found');
  return row;
}

router.get('/banners', asyncHandler(async (_req, res) => {
  const rows = await many<Record<string, unknown>>(`${BANNER_SELECT} order by sort_order, title`);
  res.json(rows.map(toBanner));
}));

router.post('/banners', validate(bannerFields), asyncHandler(async (req, res) => {
  const body = req.body as z.infer<typeof bannerFields>;
  if (body.actionType === 'tab' && !body.actionValue) throw ApiError.unprocessable('Choose which screen the banner opens', 'validation_error');
  if (body.startAt && body.endAt && Date.parse(body.endAt) <= Date.parse(body.startAt)) {
    throw ApiError.unprocessable('The end date must be after the start date', 'validation_error');
  }
  if (await one('select id from banners where title = $1', [body.title])) throw ApiError.conflict('A banner with this title already exists');
  const row = await one<Record<string, unknown>>(
    `insert into banners (id, title, subtitle, image_url, action_type, action_value, sort_order, is_active, start_at, end_at)
     values ($1, $2, $3, null, $4, $5, $6, $7, $8, $9)
     returning ${BANNER_COLUMNS}`,
    [crypto.randomUUID(), body.title, body.subtitle, body.actionType, body.actionValue, body.sortOrder, body.isActive, body.startAt, body.endAt],
  );
  await audit(req, 'banner.create', 'banner', row!.id as string, { title: body.title });
  clearConfigCache();
  res.status(201).json(toBanner(row!));
}));

router.patch('/banners/:id', validate(idParams, 'params'), validate(bannerPatch), asyncHandler(async (req, res) => {
  const id = String(req.params.id);
  const body = req.body as z.infer<typeof bannerPatch>;
  if (body.actionType === 'tab' && body.actionValue === null) throw ApiError.unprocessable('Choose which screen the banner opens', 'validation_error');
  const current = await loadBanner(id);
  const next = { ...toBanner(current), ...body };
  if (next.startAt && next.endAt && Date.parse(next.endAt) <= Date.parse(next.startAt)) {
    throw ApiError.unprocessable('The end date must be after the start date', 'validation_error');
  }
  const row = await one<Record<string, unknown>>(
    `update banners set title = $2, subtitle = $3, action_type = $4, action_value = $5, sort_order = $6, is_active = $7, start_at = $8, end_at = $9
     where id = $1
     returning ${BANNER_COLUMNS}`,
    [id, next.title, next.subtitle, next.actionType, next.actionValue, next.sortOrder, next.isActive, next.startAt, next.endAt],
  );
  await audit(req, 'banner.update', 'banner', id, body as Record<string, unknown>);
  clearConfigCache();
  res.json(toBanner(row!));
}));

router.delete('/banners/:id', validate(idParams, 'params'), asyncHandler(async (req, res) => {
  const id = String(req.params.id);
  const row = await loadBanner(id);
  await one('delete from banners where id = $1', [id]);
  removeBannerImage(row.image_url as string | null);
  await audit(req, 'banner.delete', 'banner', id, { title: row.title });
  clearConfigCache();
  res.json({ ok: true });
}));

/* --------------------------- banner image -------------------------- */
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(ApiError.unprocessable('Only JPG, PNG or WebP images are allowed'));
      return;
    }
    cb(null, true);
  },
});

const MIME_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function removeBannerImage(url: string | null) {
  if (!url) return;
  // Only ever touch files inside our own banners folder.
  const match = /\/uploads\/banners\/([a-z0-9-]+\.(?:jpg|png|webp))$/.exec(url);
  if (!match) return;
  fs.rmSync(path.join(config.uploadsDir, 'banners', match[1]), { force: true });
}

/** Replaces the banner's image. The home screen shows a banner only once it has one. */
router.post('/banners/:id/image', validate(idParams, 'params'), imageUpload.single('file'), asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw ApiError.unprocessable('Please choose an image', 'validation_error');
  const ext = MIME_EXT[file.mimetype] ?? 'bin';
  // Verify the magic bytes so a renamed non-image cannot be stored and served back.
  const isImage =
    (ext === 'jpg' && file.buffer[0] === 0xff && file.buffer[1] === 0xd8) ||
    (ext === 'png' && file.buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) ||
    (ext === 'webp' && file.buffer.subarray(0, 4).toString('ascii') === 'RIFF');
  if (!isImage) throw ApiError.unprocessable('The file is not a valid image', 'validation_error');

  const bannerId = String(req.params.id);
  const current = await loadBanner(bannerId);
  const dir = path.join(config.uploadsDir, 'banners');
  fs.mkdirSync(dir, { recursive: true });
  const name = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(dir, name), file.buffer);
  const url = `${config.publicUrl}/uploads/banners/${name}`;
  await one('update banners set image_url = $2 where id = $1', [bannerId, url]);
  removeBannerImage(current.image_url as string | null);
  await audit(req, 'banner.image', 'banner', bannerId, { imageUrl: url });
  clearConfigCache();
  res.json({ imageUrl: url });
}));

export default router;
