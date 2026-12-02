import { env } from '../../config/env.js';

export const portalOrigins = env.ADMIN_PORTAL_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean)
  .map((origin) => new URL(origin).origin);
const cookieName = 'wancom_staff_session';

export function browserMode(req, res, next) {
  res.set('Cache-Control', 'no-store');
  req.browserSession = req.get('x-wancom-session') === 'browser';
  if (req.browserSession && !portalOrigins.includes(req.get('origin'))) {
    return res.status(403).json({ message: 'Sign in through the WANCOM portal' });
  }
  next();
}

export function readBrowserSession(req) {
  const entry = req.get('cookie')?.split(';').map((part) => part.trim()).find((part) => part.startsWith(cookieName + '='));
  return entry?.slice(cookieName.length + 1);
}

function cookieOptions(req) {
  return { httpOnly: true, secure: env.NODE_ENV === 'production' || req.secure, sameSite: 'strict', path: '/api/auth' };
}

export function clearBrowserSession(req, res) {
  res.clearCookie(cookieName, cookieOptions(req));
}

export function sendSession(req, res, session) {
  const { refreshToken, sessionId, ...rest } = session;
  if (!req.browserSession) return res.json({ ...rest, refreshToken });
  res.cookie(cookieName, refreshToken, cookieOptions(req));
  return res.json({ ...rest, sessionId });
}
