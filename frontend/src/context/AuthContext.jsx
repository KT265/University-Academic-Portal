import { useCallback, useEffect, useState } from 'react';
import axiosClient, {
  PERMISSIONS_STORAGE_KEY,
  TOKEN_STORAGE_KEY,
  UNAUTHORIZED_EVENT,
  USER_STORAGE_KEY,
} from '../api/axiosClient';
import { AuthContext } from './authContext';

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readStoredPermissions() {
  try {
    const raw = localStorage.getItem(PERMISSIONS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(() => readStoredUser());
  const [dsQuyen, setDsQuyen] = useState(() => readStoredPermissions());
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const clearAuth = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem(PERMISSIONS_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setDsQuyen([]);
  }, []);

  const refreshProfile = useCallback(async () => {
    const res = await axiosClient.get('/common/profile');
    const mergedUser = {
      ...(res.data?.user || {}),
      hoSo: res.data?.hoSo || null,
    };
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(mergedUser));
    setUser(mergedUser);
    return mergedUser;
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearAuth();
      setLoading(false);
    };

    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, [clearAuth]);

  useEffect(() => {
    let active = true;
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);

    if (!storedToken) {
      return () => {
        active = false;
      };
    }

    axiosClient
      .get('/common/profile')
      .then((res) => {
        if (!active) return;
        const mergedUser = {
          ...(res.data?.user || {}),
          hoSo: res.data?.hoSo || null,
        };
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(mergedUser));
        setUser(mergedUser);
        setToken(storedToken);
      })
      .catch((err) => {
        if (!active) return;
        if (err.response?.status === 401) {
          clearAuth();
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [clearAuth]);

  const login = useCallback(async (tenDangNhap, matKhau) => {
    const res = await axiosClient.post('/auth/login', { tenDangNhap, matKhau });
    const nextToken = res.data?.token;
    const nextUser = res.data?.user || null;
    const nextPermissions = Array.isArray(res.data?.quyen) ? res.data.quyen : [];

    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    localStorage.setItem(PERMISSIONS_STORAGE_KEY, JSON.stringify(nextPermissions));

    setToken(nextToken);
    setUser(nextUser);
    setDsQuyen(nextPermissions);
    setLoading(false);

    return { user: nextUser, dsQuyen: nextPermissions };
  }, []);

  const logout = useCallback(() => {
    clearAuth();
    setLoading(false);
    if (window.location.pathname !== '/login') {
      window.location.assign('/login');
    }
  }, [clearAuth]);

  const updateHoSo = useCallback((newHoSo) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        hoSo: newHoSo,
      };
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const hasPermission = useCallback(
    (maQuyen) => dsQuyen.includes(maQuyen),
    [dsQuyen]
  );

  const maVaiTro = user?.maVaiTro || null;

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        maVaiTro,
        dsQuyen,
        loading,
        login,
        logout,
        refreshProfile,
        updateHoSo,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
