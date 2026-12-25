import { listHistory } from '../services/activity.service.js';
import { changePassword } from '../services/password.service.js';
import * as userService from '../services/user.service.js';

export async function dashboard(req, res) {
  res.json(await userService.getDashboard(req.user));
}
export async function history(req, res) {
  res.json(await listHistory(req.user.id, req.input));
}
export async function profile(req, res) {
  await userService.updateProfile(req.user.id, req.input);
  res.json({ user: { ...req.user, fullName: req.input.fullName } });
}
export async function password(req, res) {
  await changePassword(req.user.id, req.sessionId, req.input);
  res.json({ message: 'Password changed. Other devices have been logged out.' });
}
