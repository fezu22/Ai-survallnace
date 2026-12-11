const crypto = require('crypto');

function verifyDjangoPassword(raw, encoded) {
  if (typeof raw !== 'string' || typeof encoded !== 'string') return Promise.resolve(false);

  const parts = encoded.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256' ||
      !/^[1-9]\d*$/.test(parts[1]) || !parts[2]) return Promise.resolve(false);

  const iterations = Number(parts[1]);
  if (!Number.isSafeInteger(iterations) || iterations > 2147483647) return Promise.resolve(false);

  const expected = Buffer.from(parts[3], 'base64');
  if (expected.length !== 32 || expected.toString('base64') !== parts[3]) return Promise.resolve(false);

  return new Promise((resolve) => {
    crypto.pbkdf2(raw, parts[2], iterations, 32, 'sha256', (error, derived) => {
      resolve(!error && crypto.timingSafeEqual(derived, expected));
    });
  });
}

module.exports = { verifyDjangoPassword };
