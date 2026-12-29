import api, { setAccessToken, refreshSession, waitForRefresh, withSessionLock } from "./api";
const clearLegacy = () => {
  try {
    ["accessToken", "refreshToken", "user"].forEach((k) => localStorage.removeItem(k));
  } catch {
    // A browser that disables localStorage can still authenticate via cookies.
  }
};
const signIn = async (path, payload) => {
  await waitForRefresh();
  const { data } = await withSessionLock(() => api.post(path, payload));
  if (data.success) {
    clearLegacy();
    setAccessToken(data.data.accessToken);
  }
  return data;
};
export const authService = {
  register: (body) => signIn("/auth/register", body),
  login: (body) => signIn("/auth/login", body),
  async logout() {
    try {
      await waitForRefresh();
      await withSessionLock(() => api.post("/auth/logout"));
    } finally {
      setAccessToken(null);
      clearLegacy();
    }
  },
  async restore() {
    clearLegacy();
    return refreshSession();
  },
  async getProfile() {
    return (await api.get("/auth/profile")).data;
  },
  async sendOtp(email, name) {
    return (await api.post("/auth/send-otp", { email, name })).data;
  },
  async verifyOtp(email, otp) {
    return (await api.post("/auth/verify-otp", { email, otp })).data;
  },
  async resendOtp(email, name) {
    return (await api.post("/auth/resend-otp", { email, name })).data;
  },
};
export default authService;
