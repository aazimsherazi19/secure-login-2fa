import http from './api.js';

export const register = (data) => http.post('/auth/register', data);
export const login = (data) => http.post('/auth/login', data);
export const getChallenge = () => http.get('/auth/2fa/challenge');
export const verifyTwoFactor = (method, code) => http.post('/auth/2fa/verify', { method, code });
export const logout = () => http.post('/auth/logout');
export const getMe = () => http.get('/auth/me');
export const forgotPassword = (email) => http.post('/auth/forgot-password', { email });
export const resetPassword = (data) => http.post('/auth/reset-password', data);
