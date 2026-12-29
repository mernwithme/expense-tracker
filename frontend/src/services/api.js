import axios from "axios";
// Never bypass the same-origin proxy, including when an old VITE_API_URL
// is still configured in Vercel. Cross-site refresh cookies can be blocked.
const baseURL = "/api";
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
export const withSessionLock = (request) =>
  navigator.locks ? navigator.locks.request("expenseiq-refresh", request) : request();
export const waitForRefresh = async () => { if (refreshing) await refreshing.catch(() => {}); };
export const refreshSession = () => {
  if (!refreshing) {
    const request = () => sessionAPI.post("/auth/refresh");
    // Serialize rotations across tabs where Web Locks are supported.
    const response = withSessionLock(request);
    refreshing = response
      .then((r) => {
        setAccessToken(r.data.data.accessToken);
        return r.data.data;
      })
      .finally(() => {
        refreshing = null;
      });
  }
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
      } catch (refreshError) {
        // A network outage, 429, or server error does not invalidate a session.
        if (refreshError.response?.status === 401) {
          setAccessToken(null);
          window.dispatchEvent(new Event("expenseiq:session-expired"));
        }
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(err);
  },
);
export default api;
