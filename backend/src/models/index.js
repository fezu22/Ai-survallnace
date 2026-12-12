const mongoose = require('mongoose');
const { randomUUID } = require('crypto');
const { Schema } = mongoose;
const ref = (model, required = true) => ({ type: Schema.Types.ObjectId, ref: model, required, ...(required ? {} : { default: null }) });
const createdAt = { type: Date, default: Date.now };
const time = (value) => ({ type: String, default: value, match: /^([01]\d|2[0-3]):[0-5]\d$/ });
const options = (collection) => ({ collection, versionKey: false, autoIndex: false });

const clientSchema = new Schema({
  name: { type: String, required: true, maxlength: 200 },
  is_active: { type: Boolean, default: true }, created_at: createdAt,
}, options('clients'));

const branchSchema = new Schema({
  client_id: ref('Client'), name: { type: String, required: true, maxlength: 200 },
  address: { type: String, default: '' }, timezone: { type: String, default: 'Asia/Karachi', maxlength: 64 },
  after_hours_start: time('21:00'), after_hours_end: time('08:00'),
  crowd_limit: { type: Number, default: 5, min: 1, validate: Number.isInteger },
  running_enabled: { type: Boolean, default: true }, is_active: { type: Boolean, default: true }, created_at: createdAt,
}, options('branches'));
branchSchema.index({ client_id: 1, name: 1 }, { unique: true });

const userSchema = new Schema({
  client_id: ref('Client', false), email: { type: String, required: true, unique: true, maxlength: 254 },
  name: { type: String, required: true, maxlength: 200 },
  role: { type: String, required: true, enum: ['super_admin', 'owner', 'manager'] },
  password: { type: String, required: true }, is_active: { type: Boolean, default: true },
  is_staff: { type: Boolean, default: false }, is_superuser: { type: Boolean, default: false },
  last_login: { type: Date, default: null }, created_at: createdAt,
}, options('users'));
userSchema.pre('validate', function (next) {
  if (this.role && ((this.role === 'super_admin') !== (this.client_id == null))) {
    this.invalidate('client_id', 'Only a super admin has no client; owners and managers need one.');
  }
  next();
});

const userBranchSchema = new Schema({ user_id: ref('User'), branch_id: ref('Branch') }, options('user_branches'));
userBranchSchema.index({ user_id: 1, branch_id: 1 }, { unique: true });
const cameraSchema = new Schema({
  branch_id: ref('Branch'), camera_key: { type: String, required: true, maxlength: 64 },
  name: { type: String, required: true, maxlength: 200 }, rtsp_url_encrypted: { type: String, required: true },
  enabled: { type: Boolean, default: true }, status: { type: String, enum: ['online', 'offline', 'unknown'], default: 'unknown' },
  last_seen: { type: Date, default: null }, created_at: createdAt,
}, options('cameras'));
cameraSchema.index({ branch_id: 1, camera_key: 1 }, { unique: true });
const zoneSchema = new Schema({
  camera_id: ref('Camera'), name: { type: String, required: true, maxlength: 100 },
  type: { type: String, required: true, enum: ['after_hours', 'crowd', 'restricted'] },
  polygon: { type: Schema.Types.Mixed, required: true },
}, options('zones'));
zoneSchema.index({ camera_id: 1, name: 1 }, { unique: true });
const cameraStatusHistorySchema = new Schema({
  camera_id: ref('Camera'), status: { type: String, required: true, enum: ['online', 'offline'] }, at: createdAt,
}, options('camera_status_history'));
cameraStatusHistorySchema.index({ camera_id: 1, at: -1 });
const deviceKeySchema = new Schema({
  branch_id: ref('Branch'), name: { type: String, required: true, maxlength: 200 },
  key_hash: { type: String, required: true, unique: true, maxlength: 128 },
  is_active: { type: Boolean, default: true }, created_at: createdAt, last_used_at: { type: Date, default: null },
}, options('device_keys'));
const eventSchema = new Schema({
  event_id: { type: String, unique: true, default: randomUUID, match: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i },
  branch_id: ref('Branch'), camera_id: ref('Camera'),
  type: { type: String, required: true, enum: ['after_hours_motion', 'crowding', 'running', 'camera_offline', 'unusual_movement', 'fight', 'fall', 'robbery', 'suspicious_behaviour', 'forced_entry', 'customer_wait_over', 'queue_over_limit', 'cash_drawer_no_sale', 'fire', 'smoke', 'camera_tamper'] },
  confidence: { type: Number, required: true, min: 0, max: 1 }, occurred_at: { type: Date, required: true },
  meta: { type: Schema.Types.Mixed, default: () => ({}) }, status: { type: String, enum: ['new', 'false_alarm'], default: 'new' }, created_at: createdAt,
}, options('events'));
eventSchema.index({ branch_id: 1, occurred_at: -1 });
eventSchema.index({ branch_id: 1, type: 1, occurred_at: -1 });
eventSchema.index({ camera_id: 1, occurred_at: -1 });
const clipSchema = new Schema({
  event_id: { ...ref('Event'), unique: true }, clip_key: { type: String, required: true, maxlength: 300 },
  thumb_key: { type: String, default: '', maxlength: 300 },
  duration_s: { type: Number, required: true, min: 1, max: 60, validate: Number.isInteger },
  created_at: createdAt, deleted_at: { type: Date, default: null },
}, options('clips'));
clipSchema.index({ created_at: 1 });
const feedbackSchema = new Schema({
  event_id: ref('Event'), user_id: ref('User'), is_false_alarm: { type: Boolean, required: true },
  reason: { type: String, default: '' }, created_at: createdAt,
}, options('feedback'));
feedbackSchema.index({ event_id: 1, user_id: 1 }, { unique: true });
feedbackSchema.index({ created_at: 1 });
const pushTokenSchema = new Schema({
  user_id: ref('User'), token: { type: String, required: true, unique: true, maxlength: 400 },
  platform: { type: String, required: true, enum: ['android', 'ios'] }, created_at: createdAt,
}, options('push_tokens'));
const auditLogSchema = new Schema({
  user_id: ref('User', false), action: { type: String, required: true, maxlength: 60 },
  object_type: { type: String, default: '', maxlength: 60 }, object_id: { type: String, default: '', maxlength: 60 },
  details: { type: Schema.Types.Mixed, default: () => ({}) }, at: createdAt,
}, options('audit_log'));
auditLogSchema.index({ at: -1 });

module.exports = {
  Client: mongoose.models.Client || mongoose.model('Client', clientSchema),
  Branch: mongoose.models.Branch || mongoose.model('Branch', branchSchema),
  User: mongoose.models.User || mongoose.model('User', userSchema),
  UserBranch: mongoose.models.UserBranch || mongoose.model('UserBranch', userBranchSchema),
  Camera: mongoose.models.Camera || mongoose.model('Camera', cameraSchema),
  Zone: mongoose.models.Zone || mongoose.model('Zone', zoneSchema),
  CameraStatusHistory: mongoose.models.CameraStatusHistory || mongoose.model('CameraStatusHistory', cameraStatusHistorySchema),
  DeviceKey: mongoose.models.DeviceKey || mongoose.model('DeviceKey', deviceKeySchema),
  Event: mongoose.models.Event || mongoose.model('Event', eventSchema),
  Clip: mongoose.models.Clip || mongoose.model('Clip', clipSchema),
  Feedback: mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema),
  PushToken: mongoose.models.PushToken || mongoose.model('PushToken', pushTokenSchema),
  AuditLog: mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema),
};
