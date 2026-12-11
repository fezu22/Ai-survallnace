import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL, USE_MOCK } from './config';
import { MOCK_USER, MOCK_EVENTS } from './mock';

export { USE_MOCK, API_BASE_URL };
const ACCESS_KEY = '@surveillance/access';
const REFRESH_KEY = '@surveillance/refresh';
const http = axios.create({ baseURL: API_BASE_URL, timeout: 10000 });
let refreshPromise = null;
let sessionVersion = 0;
let onSessionExpired = () => {};

export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler || (() => {});
}

function setAccess(token) {
  if (token) http.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete http.defaults.headers.common.Authorization;
}

export async function logout() {
  sessionVersion += 1;
  setAccess(null);
  try { await AsyncStorage.multiRemove([ACCESS_KEY, REFRESH_KEY]); }
  finally { onSessionExpired(); }
}

async function saveTokens(access, refresh) {
  await AsyncStorage.multiSet([[ACCESS_KEY, access], [REFRESH_KEY, refresh]]);
  setAccess(access);
}

http.interceptors.request.use(config => {
  if (!API_BASE_URL) throw new Error('Set API_BASE_URL in src/config.js.');
  return config;
});

http.interceptors.response.use(response => response, async error => {
  const request = error.config;
  if (error.response?.status === 401 && request?._retried) {
    await logout();
    return Promise.reject(error);
  }
  if (error.response?.status !== 401 || !request ||
      request.url === '/api/auth/login' || request.url === '/api/auth/refresh') {
    return Promise.reject(error);
  }
  request._retried = true;
  const version = sessionVersion;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refresh = await AsyncStorage.getItem(REFRESH_KEY);
      if (!refresh) throw new Error('Session expired');
      const response = await http.post('/api/auth/refresh', { refresh });
      if (!response.data.access) throw new Error('Invalid refresh response');
      if (version !== sessionVersion) throw new Error('Session ended');
      await saveTokens(response.data.access, response.data.refresh || refresh);
      if (version !== sessionVersion) {
        setAccess(null);
        await AsyncStorage.multiRemove([ACCESS_KEY, REFRESH_KEY]);
        throw new Error('Session ended');
      }
      return response.data.access;
    })().finally(() => { refreshPromise = null; });
  }
  let access;
  try { access = await refreshPromise; }
  catch (refreshError) {
    if (version === sessionVersion) await logout();
    return Promise.reject(refreshError);
  }
  request.headers.Authorization = `Bearer ${access}`;
  return http(request);
});

export async function login(email, password) {
  let data;
  if (USE_MOCK) {
    if (email !== 'admin@example.com' || password !== 'password') throw new Error('Invalid credentials');
    data = { access: 'mock-access', refresh: 'mock-refresh' };
  } else {
    ({ data } = await http.post('/api/auth/login', { email, password }));
  }
  if (!data.access || !data.refresh) throw new Error('Invalid login response');
  await saveTokens(data.access, data.refresh);
  return data;
}

export async function getMe() {
  if (USE_MOCK) return MOCK_USER;
  return (await http.get('/api/me')).data;
}

export async function restoreSession() {
  const access = await AsyncStorage.getItem(ACCESS_KEY);
  if (!access) return null;
  setAccess(access);
  return getMe();
}

export async function getEvents(page = 1) {
  if (USE_MOCK) {
    const results = [...MOCK_EVENTS].sort((a, b) => new Date(b.occurred_at) - new Date(a.occurred_at));
    return { count: results.length, next: page * 20 < results.length ? page + 1 : null,
      previous: page > 1 ? page - 1 : null, results: results.slice((page - 1) * 20, page * 20) };
  }
  return (await http.get('/api/events', { params: { page } })).data;
}

export async function getEvent(id) {
  if (USE_MOCK) {
    const event = MOCK_EVENTS.find(item => item.id === id);
    if (!event) throw new Error('Event not found');
    return { ...event };
  }
  return (await http.get(`/api/events/${id}`)).data;
}

async function changeFalseAlarm(id, falseAlarm) {
  if (USE_MOCK) {
    const event = MOCK_EVENTS.find(item => item.id === id);
    if (!event) throw new Error('Event not found');
    event.status = falseAlarm ? 'false_alarm' : 'new';
    return { ...event };
  }
  const url = `/api/events/${id}/false-alarm`;
  return (falseAlarm ? await http.post(url) : await http.delete(url)).data;
}
export const markFalseAlarm = id => changeFalseAlarm(id, true);
export const undoFalseAlarm = id => changeFalseAlarm(id, false);
export async function registerDevice(token, platform) {
  if (USE_MOCK) return { token, platform };
  return (await http.post('/api/devices', { token, platform })).data;
}
