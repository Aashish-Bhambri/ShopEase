import api from '../../services/api';

// Thin wrappers over the shared axios instance (which attaches the admin token and
// refreshes it on 401). Each returns the response body.
const ADMIN = 'admin';

const clean = (params = {}) =>
    Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export const adminGet = (path, params) => api.get(`${ADMIN}${path}`, { params: clean(params) }).then((r) => r.data);
export const adminPost = (path, body) => api.post(`${ADMIN}${path}`, body).then((r) => r.data);
export const adminPut = (path, body) => api.put(`${ADMIN}${path}`, body).then((r) => r.data);
export const adminPatch = (path, body) => api.patch(`${ADMIN}${path}`, body).then((r) => r.data);
export const adminDelete = (path) => api.delete(`${ADMIN}${path}`).then((r) => r.data);

export const errorMessage = (error, fallback = 'Something went wrong. Please try again.') =>
    error?.response?.data?.message || (error?.request && !error?.response ? 'Cannot reach the server. Is it running?' : null) || error?.message || fallback;

export const clearAdminSession = () => {
    localStorage.removeItem('adminAccessToken');
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminRefreshToken');
};

export const hasAdminToken = () =>
    Boolean(localStorage.getItem('adminAccessToken') || localStorage.getItem('adminToken'));
