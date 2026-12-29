import type { NextFunction, Request, RequestHandler, Response } from 'express';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = 'error',
    public details?: unknown,
  ) {
    super(message);
  }

  static badRequest(message: string, code = 'bad_request', details?: unknown) {
    return new ApiError(400, message, code, details);
  }
  static unauthorized(message = 'Authentication required', code = 'unauthorized') {
    return new ApiError(401, message, code);
  }
  static forbidden(message = 'You do not have permission to do that', code = 'forbidden') {
    return new ApiError(403, message, code);
  }
  static notFound(message = 'Not found', code = 'not_found') {
    return new ApiError(404, message, code);
  }
  static conflict(message: string, code = 'conflict') {
    return new ApiError(409, message, code);
  }
  static unprocessable(message: string, code = 'validation_error', details?: unknown) {
    return new ApiError(422, message, code, details);
  }
  static tooMany(message = 'Too many requests, please slow down', code = 'rate_limited', retryAfter?: number) {
    return new ApiError(429, message, code, { retryAfter });
  }
}

type Fn = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;
export const asyncHandler = (fn: Fn): RequestHandler => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ error: { code: 'not_found', message: `Route not found: ${req.method} ${req.path}` } });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    const error: { code: string; message: string; details?: unknown } = { code: err.code, message: err.message };
    if (err.details !== undefined) {
      error.details = err.details;
      const retry = (err.details as { retryAfter?: number })?.retryAfter;
      if (retry) res.setHeader('Retry-After', String(retry));
    }
    res.status(err.status).json({ error });
    return;
  }
  if (typeof err === 'object' && err && 'code' in err && (err as { code: string }).code === '23505') {
    res.status(409).json({ error: { code: 'conflict', message: 'This value is already in use' } });
    return;
  }
  if (typeof err === 'object' && err && 'type' in err && (err as { type: string }).type === 'entity.too.large') {
    res.status(413).json({ error: { code: 'too_large', message: 'File is too large' } });
    return;
  }
  console.error('[api] unhandled error:', err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Something went wrong on our side' } });
}
