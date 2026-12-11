// ---------------------------------------------------------------------------
// API layer — single file that talks to the backend.
//
// USE_MOCK = true  → returns fake data from mock.js (no network needed)
// USE_MOCK = false → calls Django REST API at BASE_URL
// ---------------------------------------------------------------------------

import axios from 'axios';
import { MOCK_USER, MOCK_DEVICES, MOCK_EVENTS } from './mock';

const USE_MOCK = true; // ← flip to false for real Django backend
const BASE_URL = 'http://10.0.2.2:8000'; // Android emulator → host machine

// Axios instance (used only when USE_MOCK = false)
const http = axios.create({ baseURL: BASE_URL, timeout: 10000 });

// Attach token to every request
let _token = null;
export function setToken(token) {
  _token = token;
  http.defaults.headers.common['Authorization'] = token ? `Bearer ${token}` : '';
}

// Small delay helper to simulate network in mock mode
const delay = (ms = 400) => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function login(email, password) {
  if (USE_MOCK) {
    await delay();
    if (email === 'admin@example.com' && password === 'password') {
      return { token: 'mock-token-123', user: MOCK_USER };
    }
    throw new Error('Invalid credentials');
  }
  const { data } = await http.post('/api/auth/login', { email, password });
  return data; // { token, user }
}

export async function getMe() {
  if (USE_MOCK) {
    await delay(200);
    return MOCK_USER;
  }
  const { data } = await http.get('/api/me');
  return data;
}

// ---------------------------------------------------------------------------
// Events (alerts)
// ---------------------------------------------------------------------------

export async function getEvents() {
  if (USE_MOCK) {
    await delay();
    return [...MOCK_EVENTS];
  }
  const { data } = await http.get('/api/events');
  return data;
}

export async function getEvent(id) {
  if (USE_MOCK) {
    await delay(200);
    const event = MOCK_EVENTS.find(e => e.id === id);
    if (!event) throw new Error('Event not found');
    return { ...event };
  }
  const { data } = await http.get(`/api/events/${id}`);
  return data;
}

export async function markFalseAlarm(id) {
  if (USE_MOCK) {
    await delay(300);
    const event = MOCK_EVENTS.find(e => e.id === id);
    if (event) event.is_false_alarm = true;
    return { ...event };
  }
  const { data } = await http.post(`/api/events/${id}/false-alarm`);
  return data;
}

export async function undoFalseAlarm(id) {
  if (USE_MOCK) {
    await delay(300);
    const event = MOCK_EVENTS.find(e => e.id === id);
    if (event) event.is_false_alarm = false;
    return { ...event };
  }
  // Django: DELETE /api/events/{id}/false-alarm to undo
  const { data } = await http.delete(`/api/events/${id}/false-alarm`);
  return data;
}

// ---------------------------------------------------------------------------
// Devices
// ---------------------------------------------------------------------------

export async function getDevices() {
  if (USE_MOCK) {
    await delay();
    return [...MOCK_DEVICES];
  }
  const { data } = await http.get('/api/devices');
  return data;
}
