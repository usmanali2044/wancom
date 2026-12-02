import { ZodError } from 'zod';

export function notFound(req, res) { res.status(404).json({ message: 'Route not found' }); }

export function errorHandler(error, req, res, next) {
  if (error instanceof ZodError) return res.status(400).json({ message: 'Invalid request', errors: error.issues });
  if (error.response) return res.status(error.response.status || 502).json({ message: error.response.data?.message || 'Customer service request failed' });
  if (error.code === 'P2002') return res.status(409).json({ message: 'A record with that value already exists' });
  req.log?.error(error);
  res.status(error.status || 500).json({ message: error.message || 'Internal server error' });
}
