const BROWSERS = [
  [/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'], [/Chrome\/|CriOS\//, 'Chrome'], [/Safari\//, 'Safari'],
];
const SYSTEMS = [
  [/Windows/, 'Windows'], [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'],
  [/Mac OS X/, 'macOS'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux'],
];
const match = (table, text) => table.find(([pattern]) => pattern.test(text))?.[1];

export function describeClient(req) {
  const userAgent = (req.get('user-agent') || '').replace(/[^\x20-\x7e]/g, '').slice(0, 255);
  const browser = match(BROWSERS, userAgent) ?? 'Unknown browser';
  const system = match(SYSTEMS, userAgent) ?? 'unknown device';
  return { ip: req.ip ?? 'unknown', userAgent, device: `${browser} on ${system}` };
}
