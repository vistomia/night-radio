import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  clearAuthToken,
  getApiBaseUrl,
  resetApiBaseUrl,
  setApiBaseUrl,
  setAuthToken,
} from "../services/api";
import userService from "../services/userService";
import { decodeJwtPayload } from "../utils/formatters";

export const AuthContext = createContext(null);

const SESSION_STORAGE_KEY = "night_radio_session";

function saveWebSession(session) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      if (session) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    }
  } catch {}
}

function loadWebSession() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.token && parsed?.user) {
        return parsed;
      }
    }
  } catch {}
  return null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [loading, setLoading] = useState(false);
  const [hydrating, setHydrating] = useState(true);
  const [error, setError] = useState(null);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const applyAuthSession = useCallback((nextUser, nextToken = null) => {
    setUser(nextUser);
    setToken(nextToken);
    if (nextToken) {
      setAuthToken(nextToken);
      saveWebSession({ user: nextUser, token: nextToken });
    } else {
      clearAuthToken();
      saveWebSession(null);
    }
  }, []);

  useEffect(() => {
    const saved = loadWebSession();
    if (saved?.token && saved?.user) {
      const payload = decodeJwtPayload(saved.token);
      const isExpired =
        typeof payload?.exp === "number" && payload.exp * 1000 <= Date.now();
      if (!isExpired) {
        setAuthToken(saved.token);
        setToken(saved.token);
        setUser(saved.user);
      } else {
        saveWebSession(null);
      }
    }
    setHydrating(false);
  }, []);

  const resolveUserFromLogin = useCallback(async (response, fallbackEmail) => {
    const receivedToken = response?.token || null;
    if (!receivedToken) {
      throw new Error("Token de autenticação não recebido do servidor.");
    }

    setAuthToken(receivedToken);

    if (response?.user?.id) {
      return { user: response.user, token: receivedToken };
    }

    const decoded = decodeJwtPayload(receivedToken);
    if (decoded?.id) {
      try {
        const fetchedUser = await userService.getUserById(decoded.id);
        return { user: fetchedUser, token: receivedToken };
      } catch {
        return {
          user: {
            id: decoded.id,
            login: fallbackEmail.split("@")[0] || "usuario",
            email: decoded.email || fallbackEmail,
            type: decoded.role || "common",
          },
          token: receivedToken,
        };
      }
    }

    return {
      user: {
        id: null,
        login: fallbackEmail.split("@")[0] || "usuario",
        email: fallbackEmail,
        type: "common",
      },
      token: receivedToken,
    };
  }, []);

  /**
   * Autentica via POST /users/login com { email, password } e armazena o JWT real.
   */
  const login = useCallback(
    async ({ email, password }) => {
      setLoading(true);
      setError(null);

      try {
        const cleanEmail = (email || "").trim();
        const response = await userService.login({
          email: cleanEmail,
          password,
        });

        const session = await resolveUserFromLogin(response, cleanEmail);
        applyAuthSession(session.user, session.token);
        return session;
      } catch (err) {
        clearAuthToken();
        const message = err?.message || "Não foi possível realizar o login.";
        setError(message);
        const authError = new Error(message);
        authError.status = err?.status ?? 0;
        throw authError;
      } finally {
        setLoading(false);
      }
    },
    [applyAuthSession, resolveUserFromLogin]
  );

  /**
   * Cria conta via POST /users e faz login automático via POST /users/login
   * para obter um JWT válido imediatamente.
   */
  const register = useCallback(
    async ({ login: loginInput, email, password }) => {
      setLoading(true);
      setError(null);

      try {
        const cleanEmail = email.trim();
        const createdUser = await userService.createUser({
          login: loginInput.trim(),
          email: cleanEmail,
          password,
        });

        const loginResponse = await userService.login({
          email: cleanEmail,
          password,
        });

        const session = await resolveUserFromLogin(
          {
            token: loginResponse?.token,
            user: loginResponse?.user || createdUser,
          },
          cleanEmail
        );

        applyAuthSession(session.user, session.token);
        return session;
      } catch (err) {
        const message = err?.message || "Não foi possível criar a conta.";
        setError(message);
        const authError = new Error(message);
        authError.status = err?.status ?? 0;
        throw authError;
      } finally {
        setLoading(false);
      }
    },
    [applyAuthSession, resolveUserFromLogin]
  );

  const refreshProfile = useCallback(async () => {
    if (!user?.id || !token) return null;
    const freshUser = await userService.getUserById(user.id);
    applyAuthSession(freshUser, token);
    return freshUser;
  }, [applyAuthSession, token, user?.id]);

  const updateProfile = useCallback(
    async (payload) => {
      if (!user?.id) {
        throw new Error("Você precisa estar autenticado para editar o perfil.");
      }
      const updated = await userService.patchUser(user.id, payload);
      applyAuthSession(updated, token);
      return updated;
    },
    [applyAuthSession, token, user?.id]
  );

  const updateApiUrl = useCallback((nextUrl) => {
    const updated = setApiBaseUrl(nextUrl);
    setApiUrl(updated);
    return updated;
  }, []);

  const restoreDefaultApiUrl = useCallback(() => {
    const restored = resetApiBaseUrl();
    setApiUrl(restored);
    return restored;
  }, []);

  const logout = useCallback(() => {
    setError(null);
    applyAuthSession(null, null);
  }, [applyAuthSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      apiUrl,
      userType: user?.type ?? null,
      isAuthenticated: Boolean(user && token),
      isCommon: user?.type === "common",
      isValidator: user?.type === "validator",
      isAdmin: user?.type === "admin",
      canAccessDjPanel: user?.type === "admin" || user?.type === "validator",
      loading,
      hydrating,
      error,
      login,
      register,
      refreshProfile,
      updateProfile,
      updateApiUrl,
      restoreDefaultApiUrl,
      logout,
      clearError,
    }),
    [
      user,
      token,
      apiUrl,
      loading,
      hydrating,
      error,
      login,
      register,
      refreshProfile,
      updateProfile,
      updateApiUrl,
      restoreDefaultApiUrl,
      logout,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthContext;
