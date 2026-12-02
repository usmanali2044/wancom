import { env } from '../config/env.js';
import { actorFromHeaders } from '../lib/masking.js';

export function requireServiceSecret(req, res, next) {
  const supplied = req.headers['x-service-secret'];
  if (!supplied || supplied !== env.INTERNAL_SERVICE_SECRET) {
    return res.status(401).json({ message: 'Invalid service credentials' });
  }
  req.actor = actorFromHeaders(req);
  next();
}

export function requireStaffActor(...roles) {
  return (req, res, next) => {
    const role = req.actor?.actorRole;
    if (!role) return res.status(403).json({ message: 'Staff actor context required' });
    if (roles.length && !roles.includes(role)) {
      return res.status(403).json({ message: 'You do not have permission for this action' });
    }
    next();
  };
}

export function requireCustomerActor(req, res, next) {
  if (!req.actor?.actorId || req.actor.actorRole !== 'customer') {
    return res.status(403).json({ message: 'Customer actor context required' });
  }
  next();
}
