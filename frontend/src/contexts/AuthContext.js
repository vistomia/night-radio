import React, { createContext, useCallback, useMemo, useState } from "react";
import api, { clearAuthToken, setAuthToken } from "../services/api";
import userService from "../services/userService";

export const AuthContext = createContext(null);

const LOCAL_PROFILES = {
  common: {
    id: 1,
    login: "ouvinte_local",
    email: "ouvinte@ufc.br",
    type: "common",
  },
  validator: {
    id: 2,
    login: "validador_local",
    email: "validador@ufc.br",
    type: "validator",
  },
  admin: {
    id: 3,
    login: "dj_admin_local",
    email: "dj@ufc.br",
    type: "admin",
  },
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLocalSession, setIsLocalSession] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const applyAuthSession = useCallback((nextUser, nextToken = null, local = false) => {
    setUser(nextUser);
    setToken(nextToken);
    setIsLocalSession(local);
    if (nextToken) {
      setAuthToken(nextToken);
    } else {
      clearAuthToken();
    }
  }, []);

  /**
   * Preparado para consumir POST /auth/login assim que a rota for exposta no backend.
   * Espera retorno com { token, user } (ou { accessToken, user }).
   */
  const login = useCallback(
    async ({ login: loginInput, email, password }) => {
      setLoading(true);
      setError(null);

      try {
        const payload = { password };
        if (email) {
          payload.email = email.trim();
        }
        if (loginInput) {
          payload.login = loginInput.trim();
        }

        const response = await api.post("/auth/login", payload);
        const receivedToken = response?.token || response?.accessToken || null;
        const receivedUser = response?.user || {
          id: response?.id,
          login: response?.login || loginInput || email,
          email: response?.email || email || "",
          type: response?.type || "common",
        };

        applyAuthSession(receivedUser, receivedToken, !receivedToken);
        return { user: receivedUser, token: receivedToken };
      } catch (err) {
        const message =
          err?.status === 404
            ? "Rota POST /auth/login ainda não disponível no backend. Use o Modo Local abaixo para testar."
            : err?.message || "Não foi possível realizar o login.";
        setError(message);
        const authError = new Error(message);
        authError.status = err?.status ?? 0;
        throw authError;
      } finally {
        setLoading(false);
      }
    },
    [applyAuthSession]
  );

  /**
   * Cria conta via POST /users (rota já existente no backend).
   * Caso a API ainda não emita JWT no cadastro, entra em sessão local com os dados salvos.
   */
  const register = useCallback(
    async ({ login: loginInput, email, password }) => {
      setLoading(true);
      setError(null);

      try {
        const createdUser = await userService.createUser({
          login: loginInput.trim(),
          email: email.trim(),
          password,
        });

        const receivedToken = createdUser?.token || null;
        applyAuthSession(createdUser, receivedToken, !receivedToken);
        return createdUser;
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
    [applyAuthSession]
  );

  /**
   * Modo temporário de acesso local para testar e navegar pelas 3 telas
   * enquanto o backend não expõe POST /auth/login.
   */
  const loginAsLocalProfile = useCallback(
    (type = "common", customData = {}) => {
      setError(null);
      const baseProfile = LOCAL_PROFILES[type] || LOCAL_PROFILES.common;
      const localUser = {
        ...baseProfile,
        ...customData,
        type: baseProfile.type,
      };
      applyAuthSession(localUser, null, true);
      return localUser;
    },
    [applyAuthSession]
  );

  const logout = useCallback(() => {
    setError(null);
    applyAuthSession(null, null, false);
  }, [applyAuthSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      userType: user?.type ?? null,
      isAuthenticated: Boolean(user),
      isLocalSession,
      isCommon: user?.type === "common",
      isValidator: user?.type === "validator",
      isAdmin: user?.type === "admin",
      canAccessDjPanel: user?.type === "admin" || user?.type === "validator",
      loading,
      error,
      login,
      register,
      loginAsLocalProfile,
      logout,
      clearError,
    }),
    [
      user,
      token,
      isLocalSession,
      loading,
      error,
      login,
      register,
      loginAsLocalProfile,
      logout,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthContext;
