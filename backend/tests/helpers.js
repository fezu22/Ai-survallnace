const crypto = require('crypto');
const { promisify } = require('util');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { Client, Branch, User, UserBranch, Camera, Event, DeviceKey } = require('../src/models');

const pbkdf2 = promisify(crypto.pbkdf2);

async function connectTestDb() {
  const uri = process.env.MONGODB_TEST_URI || (process.env.MONGODB_URI && process.env.MONGODB_URI.replace('surveillance', 'surveillance_test'));
  if (!uri) throw new Error('MONGODB_TEST_URI or MONGODB_URI is required');
  if (mongoose.connection.readyState === 1) return; // already connected
  await mongoose.connect(uri);
  await Promise.all(Object.values(require('../src/models')).map(model => model.createIndexes()));
}

async function clearCollections() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

async function makeDjangoHash(password) {
  const hash = await pbkdf2(password, 'testSalt', 260000, 32, 'sha256');
  return `pbkdf2_sha256$260000$testSalt$${hash.toString('base64')}`;
}

function makeClient(name = 'Acme') {
  return Client.create({ name });
}

function makeBranch(client, name = 'Main') {
  return Branch.create({ client_id: client, name });
}

async function makeUser(client, role, email = null, branch = null) {
  const user = await User.create({
    client_id: client, role, email: email || `${crypto.randomUUID()}@example.com`, name: role,
    password: await makeDjangoHash('pass'),
  });
  if (branch) await UserBranch.create({ user_id: user, branch_id: branch });
  return user;
}

function makeCamera(branch, key = 'cam_1') {
  return Camera.create({ branch_id: branch, camera_key: key, name: key, rtsp_url_encrypted: 'enc' });
}

function makeEvent(branch, camera, eventId = null) {
  return Event.create({
    branch_id: branch, camera_id: camera, ...(eventId == null ? {} : { event_id: eventId }),
    type: 'after_hours_motion', confidence: 0.9, occurred_at: new Date(),
  });
}

async function makeDeviceKey(branch) {
  const rawKey = crypto.randomBytes(32).toString('hex');
  const key_hash = crypto.createHash('sha256').update(rawKey).digest('hex');
  const dk = await DeviceKey.create({ branch_id: branch, name: 'Test device', key_hash });
  return { dk, rawKey };
}

function makeJwt(userId) {
  return jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET || 'test-secret', { expiresIn: '7d' });
}

module.exports = {
  connectTestDb, clearCollections, makeDjangoHash, makeClient, makeBranch,
  makeUser, makeCamera, makeEvent, makeDeviceKey, makeJwt,
};
