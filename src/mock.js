// ---------------------------------------------------------------------------
// Mock data — used when USE_MOCK = true in api.js
// ---------------------------------------------------------------------------

export const MOCK_USER = {
  id: 1,
  name: 'Admin User',
  email: 'admin@example.com',
  role: 'admin',
};

export const MOCK_DEVICES = [
  { id: 'd1', name: 'Main Gate',      location: 'Entrance',      status: 'online'  },
  { id: 'd2', name: 'Parking Lot A',  location: 'North Parking', status: 'online'  },
  { id: 'd3', name: 'Server Room',    location: 'Basement',      status: 'online'  },
  { id: 'd4', name: 'Back Exit',      location: 'Rear',          status: 'offline' },
  { id: 'd5', name: 'Rooftop',        location: 'Top Floor',     status: 'online'  },
];

export const MOCK_EVENTS = [
  {
    id: 'e1',
    device_id: 'd1',
    device_name: 'Main Gate',
    type: 'person_detected',
    severity: 'high',
    timestamp: new Date(Date.now() - 5 * 60000).toISOString(),
    is_false_alarm: false,
    clip_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    thumbnail_url: null,
    notes: 'Unknown person detected near main gate.',
  },
  {
    id: 'e2',
    device_id: 'd2',
    device_name: 'Parking Lot A',
    type: 'vehicle_detected',
    severity: 'medium',
    timestamp: new Date(Date.now() - 22 * 60000).toISOString(),
    is_false_alarm: false,
    clip_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
    thumbnail_url: null,
    notes: 'Unregistered vehicle in parking lot.',
  },
  {
    id: 'e3',
    device_id: 'd1',
    device_name: 'Main Gate',
    type: 'motion_detected',
    severity: 'low',
    timestamp: new Date(Date.now() - 65 * 60000).toISOString(),
    is_false_alarm: true,
    clip_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4',
    thumbnail_url: null,
    notes: 'Motion in low-traffic area.',
  },
  {
    id: 'e4',
    device_id: 'd5',
    device_name: 'Rooftop',
    type: 'intrusion',
    severity: 'critical',
    timestamp: new Date(Date.now() - 3 * 60000).toISOString(),
    is_false_alarm: false,
    clip_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    thumbnail_url: null,
    notes: 'Perimeter breach on rooftop.',
  },
  {
    id: 'e5',
    device_id: 'd3',
    device_name: 'Server Room',
    type: 'tampering',
    severity: 'critical',
    timestamp: new Date(Date.now() - 10 * 60000).toISOString(),
    is_false_alarm: false,
    clip_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    thumbnail_url: null,
    notes: 'Camera tampering attempt.',
  },
];
