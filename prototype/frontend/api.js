import { Platform } from 'react-native';

const localAddress = Platform.OS === 'web'
  ? 'http://' + globalThis.location.hostname + ':8000'
  : Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000';

export const apiBase = (process.env.EXPO_PUBLIC_API_URL || localAddress).replace(/\/$/, '');

async function request(path, options) {
  const response = await fetch(apiBase + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The demo API could not complete the request.');
  return data;
}

export function loadState(revision) {
  return request('/api/state' + (revision == null ? '' : '?revision=' + revision));
}

export function perform(action, input) {
  return request('/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, input })
  });
}
