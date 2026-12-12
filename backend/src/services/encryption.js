const crypto = require('crypto');

function getKey() {
  const secret = process.env.CAMERA_KEY_SECRET;
  if (!secret) return null;
  if (!/^[A-Za-z0-9_-]{43}=$/.test(secret)) throw new Error('CAMERA_KEY_SECRET must be a Fernet key');
  const key = Buffer.from(secret, 'base64url');
  if (key.length !== 32) throw new Error('CAMERA_KEY_SECRET must be a Fernet key');
  return key;
}

function encryptRtsp(plaintext) {
  const key = getKey();
  if (!key) return plaintext;
  const timestamp = Buffer.alloc(8);
  timestamp.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000)));
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-128-cbc', key.subarray(16), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const body = Buffer.concat([Buffer.from([0x80]), timestamp, iv, ciphertext]);
  const mac = crypto.createHmac('sha256', key.subarray(0, 16)).update(body).digest();
  return Buffer.concat([body, mac]).toString('base64url').padEnd(Math.ceil((body.length + mac.length) / 3) * 4, '=');
}

function decryptRtsp(fernetToken) {
  // Older demo records have no camera URL; do not treat their marker as ciphertext.
  if (fernetToken === 'ENCRYPTED_PLACEHOLDER') return null;
  if (typeof fernetToken === 'string' && fernetToken.startsWith('rtsp://')) return fernetToken;
  const key = getKey();
  if (!key) return fernetToken;
  if (typeof fernetToken !== 'string' || !/^[A-Za-z0-9_-]+={0,2}$/.test(fernetToken)) throw new Error('Invalid Fernet token');
  const token = Buffer.from(fernetToken, 'base64url');
  if (token.length < 73 || token[0] !== 0x80 || (token.length - 57) % 16 !== 0) throw new Error('Invalid Fernet token');
  const body = token.subarray(0, -32);
  const mac = token.subarray(-32);
  const expected = crypto.createHmac('sha256', key.subarray(0, 16)).update(body).digest();
  if (!crypto.timingSafeEqual(mac, expected)) throw new Error('Invalid Fernet token');
  const decipher = crypto.createDecipheriv('aes-128-cbc', key.subarray(16), token.subarray(9, 25));
  return Buffer.concat([decipher.update(token.subarray(25, -32)), decipher.final()]).toString('utf8');
}

module.exports = { encryptRtsp, decryptRtsp };
