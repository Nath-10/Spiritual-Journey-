import axios from 'axios';

const TOKEN_KEY = 'sj_admin_token';

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t) => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', timeout: 20000 });

api.interceptors.request.use((config) => {
  const t = tokenStore.get();
  if (t && config.url.startsWith('/admin')) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (error) => {
    const url = error.config?.url || '';
    if (error.response?.status === 401 && url.startsWith('/admin') && !url.startsWith('/admin/login')) {
      tokenStore.clear();
      window.dispatchEvent(new Event('sj-auth-expired'));
    }
    return Promise.reject(error);
  }
);

export const errorMessage = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.message || (err?.code === 'ECONNABORTED' ? 'The server took too long to respond.' : err?.message === 'Network Error' ? 'Cannot reach the server. Check your connection.' : fallback);

export default api;
