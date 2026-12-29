import api, { setAccessToken, refreshSession } from "./api";
const clearLegacy = () =>
  ["accessToken", "refreshToken", "user"].forEach((k) =>
    localStorage.removeItem(k),
  );
const signIn = async (path, payload) => {
  const { data } = await api.post(path, payload);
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
      await api.post("/auth/logout");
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
