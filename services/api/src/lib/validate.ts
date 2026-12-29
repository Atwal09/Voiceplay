import { z } from 'zod';
import type { NextFunction, Request, Response } from 'express';
import { ApiError } from './http.js';

type Source = 'body' | 'query' | 'params';

export function validate<T extends z.ZodType>(schema: T, source: Source = 'body') {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const issues = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      next(ApiError.unprocessable('Please check the highlighted fields', 'validation_error', issues));
      return;
    }
    if (source === 'query') {
      // Express 5 re-parses `req.query` on every access, so the parsed result goes to res.locals.
      res.locals.query = result.data;
    } else {
      (req as unknown as Record<string, unknown>)[source] = result.data;
    }
    next();
  };
}

export async function parseAsync<T extends z.ZodType>(schema: T, data: unknown): Promise<z.infer<T>> {
  const result = await schema.safeParseAsync(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw ApiError.unprocessable('Please check the highlighted fields', 'validation_error', issues);
  }
  return result.data;
}

/* ------------------------- shared schemas ------------------------- */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(15, 'Password must be at most 15 characters')
  .refine((v) => /[a-zA-Z]/.test(v), 'Password must contain a letter');

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address');

/** Accepts local or international formats; stored without spaces/dashes. */
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-()]/g, ''))
  .refine((v) => /^\+?[1-9]\d{7,14}$/.test(v), 'Enter a valid phone number');

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(20, 'Username must be at most 20 characters')
  .regex(/^[a-z][a-z0-9_.]*$/, 'Use letters, numbers, dots and underscores. Must start with a letter');

export const nicknameSchema = z
  .string()
  .trim()
  .min(2, 'Nickname must be at least 2 characters')
  .max(24, 'Nickname must be at most 24 characters')
  .regex(/^[\p{L}\p{N} _.'-]+$/u, 'Nickname contains unsupported characters');

export const bioSchema = z.string().trim().max(160, 'Bio must be at most 160 characters');

export const uuidSchema = z.string().uuid();

export const pagination = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0),
});

export const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'root', 'system', 'official', 'voiceplay', 'support', 'help', 'moderator', 'staff', 'security', 'null', 'undefined',
]);
