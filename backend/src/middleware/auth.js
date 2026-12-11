const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { User, DeviceKey } = require('../models');

function bearer(req) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
  return match && match[1];
}

async function jwtAuth(req, res, next) {
  const token = bearer(req);
  if (!token || !process.env.JWT_SECRET) return res.status(401).json({ detail: 'Invalid credentials' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (_) {
    return res.status(401).json({ detail: 'Invalid credentials' });
  }
  const id = payload && (payload.sub || payload.user_id);
  if (!id) return res.status(401).json({ detail: 'Invalid credentials' });
  try {
    const user = await User.findById(id);
    if (!user || !user.is_active) return res.status(401).json({ detail: 'Invalid credentials' });
    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'CastError') return res.status(401).json({ detail: 'Invalid credentials' });
    return next(err);
  }
}

async function deviceKeyAuth(req, res, next) {
  const token = bearer(req);
  if (!token) return res.status(401).json({ detail: 'Invalid credentials' });
  const key_hash = crypto.createHash('sha256').update(token).digest('hex');
  try {
    const deviceKey = await DeviceKey.findOneAndUpdate(
      { key_hash, is_active: true }, { $set: { last_used_at: new Date() } }, { new: true },
    );
    if (!deviceKey) return res.status(401).json({ detail: 'Invalid credentials' });
    req.deviceKey = deviceKey;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { jwtAuth, deviceKeyAuth };
