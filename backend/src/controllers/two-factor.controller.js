import * as twoFactor from '../services/two-factor.service.js';

export async function setup(req, res) {
  res.json(await twoFactor.startSetup(req.user, req.input.password));
}
export async function enable(req, res) {
  res.json({ backupCodes: await twoFactor.enable(req.user.id, req.sessionId, req.input.code) });
}
export async function disable(req, res) {
  await twoFactor.disable(req.user.id, req.input);
  res.json({ message: 'Two-factor authentication is off.' });
}
export async function regenerate(req, res) {
  res.json({ backupCodes: await twoFactor.regenerateBackupCodes(req.user.id, req.input) });
}
