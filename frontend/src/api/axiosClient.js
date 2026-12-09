import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'uniportal_token';
export const USER_STORAGE_KEY = 'uniportal_user';
export const PERMISSIONS_STORAGE_KEY = 'uniportal_permissions';
export const UNAUTHORIZED_EVENT = 'uniportal:unauthorized';

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isLoginRequest = requestUrl.includes('/auth/login');

    if (status === 401 && !isLoginRequest) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
      localStorage.removeItem(PERMISSIONS_STORAGE_KEY);

      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));

      if (window.location.pathname !== '/login') {
        window.location.replace('/login');
      }
    }

    return Promise.reject(error);
  }
);

export default axiosClient;
