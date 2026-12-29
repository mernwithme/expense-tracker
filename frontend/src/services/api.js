import axios from "axios";
const baseURL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/api\/?$|\/$/, "") + "/api"
  : "/api";
const api = axios.create({ baseURL, withCredentials: true, timeout: 30000 });
const sessionAPI = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 30000,
});
let accessToken = null,
  refreshing = null;
export const setAccessToken = (value) => {
  accessToken = value;
};
export const refreshSession = () => {
  if (!refreshing)
    refreshing = sessionAPI
      .post("/auth/refresh")
      .then((r) => {
        setAccessToken(r.data.data.accessToken);
        return r.data.data;
      })
      .finally(() => {
        refreshing = null;
      });
  return refreshing;
};
api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = "Bearer " + accessToken;
  return config;
});
api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const request = err.config;
    if (
      err.response?.status === 401 &&
      request &&
      !request._retry &&
      !request.url?.startsWith("/auth/")
    ) {
      request._retry = true;
      try {
        await refreshSession();
        return api(request);
      } catch {
        setAccessToken(null);
        window.dispatchEvent(new Event("expenseiq:session-expired"));
      }
    }
    return Promise.reject(err);
  },
);
export default api;
