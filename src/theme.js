// Shared design tokens — dark surveillance theme
export const C = {
  bg:        '#0d0d0f',
  surface:   '#16161a',
  card:      '#1e1e24',
  border:    '#2a2a35',
  primary:   '#6366f1',
  primaryDim:'#6366f130',
  danger:    '#ef4444',
  dangerDim: '#ef444425',
  warning:   '#f59e0b',
  success:   '#22c55e',
  text:      '#f1f1f3',
  muted:     '#7c7c8a',
  faint:     '#3a3a46',
};

export const EVENT_LABEL = {
  after_hours_motion: 'After-hours motion',
  crowding: 'Crowding',
  running: 'Running',
  camera_offline: 'Camera offline',
};

export function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
