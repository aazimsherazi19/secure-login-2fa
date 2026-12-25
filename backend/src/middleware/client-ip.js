import net from 'node:net';

/**
 * Takes the visitor's address from a header that the hosting proxy always overwrites, such as X-Real-IP on Railway.
 * Only safe when every request passes through that proxy, because anyone else could write the header.
 */
export const clientIp = (header) => (req, _res, next) => {
  const value = req.get(header)?.trim();
  if (value && net.isIP(value)) Object.defineProperty(req, 'ip', { value });
  next();
};
