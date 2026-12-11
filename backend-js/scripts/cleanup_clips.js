const path = require('path');
const mongoose = require('mongoose');
const { Clip } = require('../src/models');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required');

  try {
    const hasDatabase = /^mongodb(?:\+srv)?:\/\/[^/?]+\/[^?]+/.test(uri);
    await mongoose.connect(uri, hasDatabase ? {} : { dbName: 'surveillance' });
    const now = new Date();
    const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const result = await Clip.updateMany(
      { deleted_at: null, created_at: { $lt: cutoff } },
      { $set: { deleted_at: now } },
    );
    console.log(`Clips marked for deletion: ${result.modifiedCount}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(`Clip cleanup failed: ${err.message}`);
  process.exitCode = 1;
});
