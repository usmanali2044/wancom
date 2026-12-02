import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { audit } from '../../lib/audit.js';
import { customerService } from '../../integrations/customer-service.client.js';
import { requirePermission, scopedCities, scopedDealerIds, scopedBranchIds } from '../../middleware/auth.js';

export const complaintRouter = Router();
complaintRouter.get('/', requirePermission('feedback', 'read'), asyncHandler(async (req, res) => {
  const allowedCities = scopedCities(req.user);
  const dealerIds = scopedDealerIds(req.user);
  const branchIds = scopedBranchIds(req.user);
  if (req.user.role === 'manager' && allowedCities.length === 0) return res.json([]);
  const requestedCity = req.query.city || req.query.cities;
  if (req.user.role === 'manager' && requestedCity && !allowedCities.includes(requestedCity)) {
    return res.status(403).json({ message: 'Feedback city is outside your assigned locations' });
  }
  const cities = req.user.role === 'manager' ? (requestedCity ? [requestedCity] : allowedCities) : (requestedCity ? [requestedCity] : []);
  const response = await customerService.get('/feedback', { params: { ...req.query, city: undefined, cities: cities.join(',') || undefined, dealerIds: dealerIds.length ? dealerIds.join(',') : undefined, branchIds: branchIds.length ? branchIds.join(',') : undefined } });
  res.json(response.data);
}));
complaintRouter.patch('/:id/status', requirePermission('feedback', 'update'), asyncHandler(async (req, res) => {
  const allowedCities = scopedCities(req.user);
  const dealerIds = scopedDealerIds(req.user);
  const branchIds = scopedBranchIds(req.user);
  if (req.user.role === 'manager' && allowedCities.length === 0) return res.status(403).json({ message: 'No feedback location is assigned to this manager' });
  const list = await customerService.get('/feedback', { params: { cities: allowedCities.join(',') || undefined, dealerIds: dealerIds.length ? dealerIds.join(',') : undefined, branchIds: branchIds.length ? branchIds.join(',') : undefined } });
  if (!list.data.some((item) => item.id === Number(req.params.id))) return res.status(403).json({ message: 'Feedback is outside your assigned locations' });
  const response = await customerService.patch(`/feedback/${req.params.id}/status`, { status: req.body.status });
  await audit(req, 'feedback.status_changed', 'feedback', req.params.id, { status: req.body.status }); res.json(response.data);
}));
