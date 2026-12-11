export const MOCK_USER = {
  name: 'Demo Owner', email: 'admin@example.com', role: 'owner', branches: [],
};

const sampleClip = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
export const MOCK_EVENTS = [
  { id: 'e1', type: 'after_hours_motion', camera_name: 'Main Gate', branch_name: 'Main Branch', occurred_at: new Date(Date.now() - 5 * 60000).toISOString(), confidence: 0.9, status: 'new', duration_s: 15, clip_url: sampleClip, thumb_url: null },
  { id: 'e2', type: 'crowding', camera_name: 'Cash Counter', branch_name: 'Main Branch', occurred_at: new Date(Date.now() - 22 * 60000).toISOString(), confidence: 0.8, status: 'new', duration_s: 18, clip_url: sampleClip, thumb_url: null },
  { id: 'e3', type: 'running', camera_name: 'Back Exit', branch_name: 'Main Branch', occurred_at: new Date(Date.now() - 65 * 60000).toISOString(), confidence: 0.7, status: 'false_alarm', duration_s: 12, clip_url: sampleClip, thumb_url: null },
];
