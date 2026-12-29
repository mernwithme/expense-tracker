import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import authService from "../services/authService";
import { useQueryClient } from "@tanstack/react-query";
const AuthContext = createContext(null);
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
export const AuthProvider = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [restoreError, setRestoreError] = useState("");
  const attempt = useRef(0);
  const retryRestore = useCallback(async () => {
    const id = ++attempt.current;
    setLoading(true);
    setRestoreError("");
    try {
      const data = await authService.restore();
      if (attempt.current === id) setUser(data.user);
    } catch (error) {
      if (attempt.current !== id) return;
      if (error.response?.status === 401) setUser(null);
      else setRestoreError("Unable to restore your session. Check your connection and try again.");
    } finally {
      if (attempt.current === id) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const expire = () => {
      ++attempt.current;
      queryClient.clear();
      setUser(null);
      setRestoreError("");
      setLoading(false);
    };
    window.addEventListener("expenseiq:session-expired", expire);
    retryRestore();
    return () => {
      // Invalidate pending asynchronous work, not a DOM ref.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++attempt.current;
      window.removeEventListener("expenseiq:session-expired", expire);
    };
  }, [queryClient, retryRestore]);
  const signIn = async (fn, body) => {
    ++attempt.current;
    queryClient.clear();
    try {
      const res = await fn(body);
      setUser(res.data.user);
      setRestoreError("");
      return res;
    } finally {
      setLoading(false);
    }
  };
  const login = (body) => signIn(authService.login, body);
  const register = (body) => signIn(authService.register, body);
  const logout = async () => {
    ++attempt.current;
    try {
      await authService.logout();
    } finally {
      queryClient.clear();
      setUser(null);
      setRestoreError("");
      setLoading(false);
    }
  };
  return (
    <AuthContext.Provider value={{ user, loading, restoreError, retryRestore, isAuthenticated: !!user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
export default AuthContext;
