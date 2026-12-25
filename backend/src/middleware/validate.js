import { AppError } from '../utils/errors.js';

/** Replaces untrusted input with the parsed result, so unknown fields never reach a controller. */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) fields[issue.path[0] ?? 'form'] ??= issue.message;
    return next(new AppError(400, 'VALIDATION_FAILED', 'Check the highlighted fields.', fields));
  }
  req.input = result.data;
  next();
};
