import axios from 'axios';

const http = axios.create({ baseURL: '/api', timeout: 20000 });
let csrfRequest = null;
let onSignedOut = () => {};
export const setSignedOutHandler = (handler) => { onSignedOut = handler; };

/** Kept in memory only. The session itself is in an HTTP-only cookie that scripts cannot read. */
function csrfToken() {
  csrfRequest ??= http.get('/auth/csrf').then((data) => data.csrfToken).catch((error) => {
    csrfRequest = null;
    throw error;
  });
  return csrfRequest;
}

http.interceptors.request.use(async (config) => {
  if (config.method !== 'get') config.headers['X-CSRF-Token'] = await csrfToken();
  return config;
});

http.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const details = error.response?.data?.error;
    if (details?.code === 'CSRF_INVALID' && !error.config.retried) {
      csrfRequest = null;
      return http.request({ ...error.config, retried: true });
    }
    if (details?.code === 'NOT_AUTHENTICATED') onSignedOut();
    const failure = new Error(details?.message ?? 'Cannot reach the server. Check that it is running and try again.');
    failure.code = details?.code ?? 'NETWORK';
    failure.fields = details?.fields ?? {};
    throw failure;
  },
);
export default http;
