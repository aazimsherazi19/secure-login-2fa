import { AppError } from '../utils/errors.js';

export const notFound = (_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'That address does not exist.'));

// Express recognises an error handler by its four parameters.
export function errorHandler(error, req, res, _next) {
  if (res.headersSent) return res.destroy();
  if (error instanceof AppError) {
    return res.status(error.status).json({
      error: { code: error.code, message: error.message, ...(error.fields && { fields: error.fields }) },
    });
  }
  if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    return res.status(error.status).json({ error: { code: 'BAD_REQUEST', message: 'The request could not be read.' } });
  }
  // The stack stays on the server. SQL values and request bodies are never logged.
  console.error(`[error] ${req.method} ${req.path}`, error.code ?? '', error.stack);
  res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong. Try again shortly.' } });
}
