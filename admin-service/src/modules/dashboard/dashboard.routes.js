import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { prisma } from '../../lib/prisma.js';
import { customerService } from '../../integrations/customer-service.client.js';
import { requirePermission, scopedCities, scopedDealerIds, scopedBranchIds } from '../../middleware/auth.js';

export const dashboardRouter = Router();
dashboardRouter.get('/', requirePermission('dashboard', 'read'), asyncHandler(async (req, res) => {
  const cities = scopedCities(req.user);
  const dealerIds = scopedDealerIds(req.user);
  const branchIds = scopedBranchIds(req.user);
  const knownCities = ['Islamabad', 'Karachi', 'Rawalpindi'];
  const requestedCity = typeof req.query.city === 'string' ? req.query.city : '';
  if (requestedCity && !knownCities.includes(requestedCity)) return res.status(400).json({ message: 'City must be Islamabad, Karachi or Rawalpindi' });
  if (requestedCity && cities.length && !cities.includes(requestedCity)) return res.status(403).json({ message: 'That city is outside your scope' });
  const cityScope = requestedCity ? [requestedCity] : cities;
  const range = Number(req.query.days);
  const days = [7, 30, 90].includes(range) ? range : 30;
  const branch = req.user.role === 'manager' ? await prisma.branch.findFirst({
    where: { id: { in: branchIds }, dealerId: req.user.dealerId, city: { in: cityScope } },
    select: { name: true, city: true },
  }) : null;
  if (req.user.role === 'manager' && !branch) return res.status(403).json({ message: 'No branch is available in your assigned scope' });
  const { data } = await customerService.get('/dashboard', { params: { cities: cityScope.join(',') || undefined, dealerIds: dealerIds.length ? dealerIds.join(',') : undefined, branchIds: branchIds.length ? branchIds.join(',') : undefined, days } });
  res.json({ ...data, branch, paymentMode: 'customer_service_status' });
}));
