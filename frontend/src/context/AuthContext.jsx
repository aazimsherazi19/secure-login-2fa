import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setSignedOutHandler } from '../services/api.js';
import * as authApi from '../services/auth.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [account, setAccount] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | offline

  const refresh = useCallback(async () => {
    try {
      setAccount(await authApi.getMe());
      setStatus('ready');
    } catch (error) {
      setAccount(null);
      setStatus(error.code === 'NOT_AUTHENTICATED' ? 'ready' : 'offline');
    }
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => setAccount(null));
    refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await authApi.logout();
    setAccount(null);
  }, []);

  const value = useMemo(
    () => ({ user: account?.user, twoFactor: account?.twoFactor, status, refresh, logout }),
    [account, status, refresh, logout],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}
