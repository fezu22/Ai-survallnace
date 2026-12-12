const admin = require('firebase-admin');
const { User, UserBranch, PushToken, Camera } = require('../models');

const labels = {
  after_hours_motion: 'After-hours motion', crowding: 'Crowding detected', running: 'Running detected',
  camera_offline: 'Camera offline', unusual_movement: 'Unusual movement', fight: 'Fight detected',
  fall: 'Fall detected', robbery: 'Robbery detected', suspicious_behaviour: 'Suspicious behaviour',
  forced_entry: 'Forced entry', customer_wait_over: 'Customer wait over limit', queue_over_limit: 'Queue over limit',
  cash_drawer_no_sale: 'Cash drawer, no sale', fire: 'Fire detected', smoke: 'Smoke detected', camera_tamper: 'Camera tamper',
};

async function sendPushToBranch(branch, event) {
  const credentials = process.env.FIREBASE_CREDENTIALS_JSON;
  if (!credentials) return;
  const app = admin.apps.find((item) => item && item.name === 'branch-push') ||
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(credentials)) }, 'branch-push');
  const assignments = await UserBranch.find({ branch_id: branch._id }).distinct('user_id');
  const access = [{ _id: { $in: assignments }, role: 'manager' }];
  if (branch.is_active !== false) access.push({ role: 'super_admin' }, { role: 'owner', client_id: branch.client_id });
  const users = await User.find({ is_active: true, $or: access }).distinct('_id');
  const tokens = await PushToken.find({ user_id: { $in: users } }).distinct('token');
  if (!tokens.length) return;
  const camera = event.camera_id && event.camera_id.name ? event.camera_id : await Camera.findById(event.camera_id);
  const message = {
    notification: { title: labels[event.type] || event.type, body: `${camera ? camera.name : 'Camera'} - ${branch.name}` },
    data: { event_id: String(event.event_id), type: String(event.type) },
  };
  for (let i = 0; i < tokens.length; i += 500) {
    await admin.messaging(app).sendEachForMulticast({ ...message, tokens: tokens.slice(i, i + 500) });
  }
}
module.exports = { sendPushToBranch };
