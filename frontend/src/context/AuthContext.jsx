import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { tokenStore } from '../api/client.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const logout = useCallback(async () => {
    try { if (tokenStore.get()) await api.post('/admin/logout'); } catch { /* token may already be invalid */ }
    tokenStore.clear();
    setAdmin(null);
  }, []);

  useEffect(() => {
    if (!tokenStore.get()) return;
    api.get('/admin/me').then((r) => setAdmin(r.data.admin)).catch(() => tokenStore.clear()).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onExpired = () => setAdmin(null);
    window.addEventListener('sj-auth-expired', onExpired);
    return () => window.removeEventListener('sj-auth-expired', onExpired);
  }, []);

  const login = async (email, password) => {
    const r = await api.post('/admin/login', { email, password });
    tokenStore.set(r.data.token);
    setAdmin(r.data.admin);
  };

  return <AuthContext.Provider value={{ admin, loading, login, logout }}>{children}</AuthContext.Provider>;
}
