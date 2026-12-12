const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { Client, Branch, Camera, DeviceKey } = require('../src/models');
const { encryptRtsp } = require('../src/services/encryption');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const required = ['client-name', 'branch-name', 'branch-address', 'branch-tz', 'camera-key', 'camera-name', 'rtsp-url'];

function parseArgs(args) {
  const values = {};
  for (let i = 0; i < args.length; i += 1) {
    const option = args[i];
    if (!option.startsWith('--') || !required.includes(option.slice(2))) {
      throw new Error(`Unknown argument: ${option}`);
    }
    if (!args[i + 1] || args[i + 1].startsWith('--')) {
      throw new Error(`Missing value for ${option}`);
    }
    values[option.slice(2)] = args[++i];
  }
  const missing = required.filter((name) => !values[name] || !values[name].trim());
  if (missing.length) throw new Error(`Missing required arguments: ${missing.map((name) => `--${name}`).join(', ')}`);
  return values;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!process.env.CAMERA_KEY_SECRET) throw new Error('CAMERA_KEY_SECRET is required');
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  const encryptedUrl = encryptRtsp(args['rtsp-url']);
  if (encryptedUrl === args['rtsp-url']) throw new Error('RTSP encryption is unavailable');

  try {
    await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || 'surveillance' });
    const client = await Client.findOneAndUpdate(
      { name: args['client-name'] }, { $setOnInsert: { name: args['client-name'] } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );
    const result = await Branch.findOneAndUpdate(
      { client_id: client._id, name: args['branch-name'] },
      { $setOnInsert: { address: args['branch-address'], timezone: args['branch-tz'] } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true, includeResultMetadata: true },
    );
    if (result.lastErrorObject.updatedExisting) {
      console.log('Client and branch already exist; skipping setup.');
      return;
    }
    const branch = result.value;
    await Camera.create({ branch_id: branch._id, camera_key: args['camera-key'], name: args['camera-name'], rtsp_url_encrypted: encryptedUrl });
    const rawKey = crypto.randomBytes(32).toString('hex');
    await DeviceKey.create({ branch_id: branch._id, name: args['camera-name'], key_hash: crypto.createHash('sha256').update(rawKey).digest('hex') });
    console.log('SAVE THIS KEY — it will not be shown again');
    console.log(rawKey);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(`Setup failed: ${err.message}`);
  process.exitCode = 1;
});
