import http from './api.js';

export const getDashboard = () => http.get('/user/dashboard');
export const getLoginHistory = (page, result) => http.get('/user/login-history', { params: { page, result } });
export const updateProfile = (fullName) => http.patch('/user/profile', { fullName });
export const changePassword = (data) => http.post('/user/password', data);
export const startTwoFactorSetup = (password) => http.post('/2fa/setup', { password });
export const enableTwoFactor = (code) => http.post('/2fa/enable', { code });
export const disableTwoFactor = (data) => http.post('/2fa/disable', data);
export const regenerateBackupCodes = (data) => http.post('/2fa/backup-codes', data);
