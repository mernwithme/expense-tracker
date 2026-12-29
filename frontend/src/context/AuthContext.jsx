import { createContext, useContext, useState, useEffect } from "react";
import authService from "../services/authService";
import {useQueryClient} from "@tanstack/react-query";
const AuthContext = createContext(null);
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
export const AuthProvider = ({ children }) => {
  const queryClient=useQueryClient();
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let mounted = true;
    const expire = () => {queryClient.clear();setUser(null);};
    window.addEventListener("expenseiq:session-expired", expire);
    authService
      .restore()
      .then((data) => {
        if (mounted) setUser(data.user);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
      window.removeEventListener("expenseiq:session-expired", expire);
    };
  }, [queryClient]);
  const login = async (body) => {
    queryClient.clear();
    const res = await authService.login(body);
    setUser(res.data.user);
    return res;
  };
  const register = async (body) => {
    queryClient.clear();
    const res = await authService.register(body);
    setUser(res.data.user);
    return res;
  };
  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      queryClient.clear();
      setUser(null);
    }
  };
  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
export default AuthContext;
