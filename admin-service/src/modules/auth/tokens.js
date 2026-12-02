import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

const issuer = 'wancom-admin';
const audience = 'wancom-staff';

export function signStaffToken(payload, type, expiresIn) {
  const secret = type === 'access' ? env.JWT_ACCESS_SECRET : env.JWT_REFRESH_SECRET;
  return jwt.sign({ ...payload, type }, secret, { algorithm: 'HS256', issuer, audience, expiresIn });
}

export function verifyStaffToken(token, type) {
  const secret = type === 'access' ? env.JWT_ACCESS_SECRET : env.JWT_REFRESH_SECRET;
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'], issuer, audience });
  if (payload.type !== type || !Number.isSafeInteger(payload.sub) || payload.sub <= 0 ||
      !Number.isSafeInteger(payload.exp) || (type === 'access' && !Number.isSafeInteger(payload.sid))) {
    throw new Error('Invalid token claims');
  }
  return payload;
}
