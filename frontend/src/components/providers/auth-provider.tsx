"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { authLogin, authLogout, authMe, authVerifyTwoFactor, ApiError } from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { AuthTwoFactorChallengeResponse, AuthUser } from "@/lib/types";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  pendingTwoFactor: AuthTwoFactorChallengeResponse | null;
  login: (email: string, password: string) => Promise<void>;
  verifyTwoFactor: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  clearError: () => void;
  hasPermission: (permission?: string | string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingTwoFactor, setPendingTwoFactor] =
    useState<AuthTwoFactorChallengeResponse | null>(null);

  const refreshUser = useCallback(async () => {
    setLoading(true);
    try {
      const response = await authMe();
      setUser(response.user);
      setPendingTwoFactor(null);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setPendingTwoFactor(null);
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : t("auth.error.loadSession", undefined, "Unable to load user session"));
      }
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    try {
      const response = await authLogin(email, password);

      if (response.requiresTwoFactor) {
        setPendingTwoFactor(response);
        setUser(null);
        setError(null);
        return;
      }

      setPendingTwoFactor(null);
      setUser(response.user);
      setError(null);
    } catch (err) {
      setPendingTwoFactor(null);
      setUser(null);
      setError(err instanceof Error ? err.message : t("auth.error.loginFailed", undefined, "Login failed"));
      throw err;
    } finally {
      setLoading(false);
    }
  }, [t]);

  const verifyTwoFactor = useCallback(
    async (code: string) => {
      if (!pendingTwoFactor) {
        throw new Error(t("auth.error.noPending2fa", undefined, "No 2FA challenge pending"));
      }

      setLoading(true);
      try {
        const response = await authVerifyTwoFactor(
          pendingTwoFactor.challengeId,
          pendingTwoFactor.challengeToken,
          code,
        );

        setUser(response.user);
        setPendingTwoFactor(null);
        setError(null);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t("auth.error.twoFactorVerificationFailed", undefined, "Two-factor verification failed"),
        );
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [pendingTwoFactor, t],
  );

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await authLogout();
    } finally {
      setUser(null);
      setPendingTwoFactor(null);
      setLoading(false);
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const hasPermission = useCallback(
    (permission?: string | string[]) => {
      if (!permission) return true;
      if (!user) return false;

      const needed = Array.isArray(permission) ? permission : [permission];
      return needed.some((code) => user.permissions.includes(code));
    },
    [user],
  );

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      pendingTwoFactor,
      login,
      verifyTwoFactor,
      logout,
      refreshUser,
      clearError,
      hasPermission,
    }),
    [
      user,
      loading,
      error,
      pendingTwoFactor,
      login,
      verifyTwoFactor,
      logout,
      refreshUser,
      clearError,
      hasPermission,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
