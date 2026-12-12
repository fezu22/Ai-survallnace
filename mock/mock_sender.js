// Send mock edge events using Node.js.
const { randomUUID, randomInt } = require('crypto');

const TYPES = ['after_hours_motion', 'crowding', 'running', 'camera_offline'];

async function request(baseUrl, deviceKey, path, body) {
  const response = await fetch(new URL(path, baseUrl), {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${deviceKey}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(10000),
  });
  let data = {};
  try { data = await response.json(); } catch (_) { /* Response has no JSON body. */ }
  return { status: response.status, data };
}

async function main() {
  const count = process.argv[2] === undefined ? 5 : Number(process.argv[2]);
  if (!Number.isSafeInteger(count) || count < 1) throw new Error('Count must be a positive integer.');
  const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3000';
  const deviceKey = process.env.DEVICE_KEY;
  const cameraId = process.env.CAMERA_ID || 'cam_front';
  if (!deviceKey) throw new Error('DEVICE_KEY is required.');
  let branchId = process.env.BRANCH_ID;
  if (!branchId) {
    const config = await request(baseUrl, deviceKey, '/v1/edge/config');
    if (config.status !== 200 || !config.data.branch_id) throw new Error('Unable to load edge config; check the backend and device key.');
    branchId = config.data.branch_id;
  }
  console.log(`Sending ${count} mock events…`);
  let failed = false;
  for (let i = 0; i < count; i += 1) {
    const eventId = randomUUID();
    const now = new Date();
    const prefix = `uploads/${branchId}/${now.toISOString().slice(0, 10)}/${eventId.slice(0, 8)}`;
    const payload = {
      event_id: eventId, camera_id: cameraId, type: TYPES[randomInt(TYPES.length)],
      confidence: Math.round((0.6 + Math.random() * 0.4) * 100) / 100,
      occurred_at: now.toISOString(), clip_key: `${prefix}.mp4`, thumb_key: `${prefix}.jpg`,
      duration_s: randomInt(5, 31), meta: { zone: 'entrance', people: randomInt(1, 5) },
    };
    const result = await request(baseUrl, deviceKey, '/v1/edge/events', payload);
    console.log(`  [${i + 1}] HTTP ${result.status}`);
    if (result.status < 200 || result.status >= 300) failed = true;
  }
  if (failed) throw new Error('One or more mock events failed.');
  console.log('Done.');
}

if (require.main === module) {
  main().catch(() => { console.error('Mock sender failed. Check the backend and configuration.'); process.exitCode = 1; });
}

module.exports = { main };
