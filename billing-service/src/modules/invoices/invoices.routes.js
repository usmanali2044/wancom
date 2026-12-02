import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { applyRoleMasking } from '../../lib/masking.js';
import { httpError } from '../../middleware/error-handler.js';
import {
  customerBillingSummary,
  generateInvoiceForCustomer,
  getInvoice,
  listInvoices,
} from './invoice.engine.js';

export const invoicesRouter = Router();

function scopedCities(actor) {
  if (actor?.actorRole === 'manager') return actor.actorCities || [];
  return null;
}
function scopedBranches(actor) { return actor?.actorRole === 'manager' ? (actor.actorBranchIds || []) : null; }
const dealerRoles = ['dealer_owner', 'dealer_admin', 'billing_staff', 'support_staff', 'field_agent'];
function scopedDealers(actor) {
  if (dealerRoles.includes(actor?.actorRole)) return actor.actorDealerId ? [actor.actorDealerId] : [];
  return actor?.actorDealerIds?.length ? actor.actorDealerIds : null;
}

invoicesRouter.get('/', asyncHandler(async (req, res) => {
  const cities = scopedCities(req.actor);
  const dealers = scopedDealers(req.actor);
  const branches = scopedBranches(req.actor);
  if ((cities && !cities.length) || (dealers && !dealers.length) || (branches && !branches.length)) return res.json({ items: [], total: 0, page: 1, pageSize: 20, pages: 0 });
  const result = await listInvoices({ ...req.query, cities: cities || undefined, dealerIds: dealers || undefined, branchIds: branches || undefined });
  res.json({
    ...result,
    items: result.items.map((item) => applyRoleMasking(item, req.actor?.actorRole)),
  });
}));

invoicesRouter.get('/customer/:customerId/summary', asyncHandler(async (req, res) => {
  if (req.actor?.actorRole === 'customer' && String(req.params.customerId) !== String(req.actor.actorId)) {
    throw httpError(403, 'Forbidden');
  }
  const summary = await customerBillingSummary(req.params.customerId);
  const cities = scopedCities(req.actor);
  if (cities && summary.city && !cities.includes(summary.city)) {
    throw httpError(403, 'Customer outside assigned cities');
  }
  const dealers = scopedDealers(req.actor);
  if (dealers && (!summary.dealerId || !dealers.includes(summary.dealerId))) throw httpError(403, 'Customer outside assigned dealer');
  const branches = scopedBranches(req.actor);
  if (branches && (!summary.branchId || !branches.includes(summary.branchId))) throw httpError(403, 'Customer outside assigned branch');
  res.json(applyRoleMasking(summary, req.actor?.actorRole));
}));

invoicesRouter.post('/initial/:customerId', asyncHandler(async (req, res) => {
  if (!['super_admin', 'admin', 'manager'].includes(req.actor?.actorRole)) throw httpError(403, 'Staff approval is required');
  const result = await generateInvoiceForCustomer(Number(req.params.customerId), { onboarding: true });
  res.status(result.created ? 201 : 200).json(result);
}));

invoicesRouter.post('/generate/:customerId', asyncHandler(async (req, res) => {
  const result = await generateInvoiceForCustomer(Number(req.params.customerId), {
    chargeInstallation: req.body?.chargeInstallation === true,
    notes: req.body?.notes,
  });
  res.status(result.created ? 201 : 200).json(result);
}));

invoicesRouter.get('/:id', asyncHandler(async (req, res) => {
  if (!/^\d+$/.test(String(req.params.id))) throw httpError(404, 'Invoice not found');
  const invoice = await getInvoice(req.params.id);
  if (!invoice) throw httpError(404, 'Invoice not found');
  const cities = scopedCities(req.actor);
  if (cities && (!invoice.city || !cities.includes(invoice.city))) {
    throw httpError(403, 'Invoice outside assigned cities');
  }
  const dealers = scopedDealers(req.actor);
  if (dealers && (!invoice.dealerId || !dealers.includes(invoice.dealerId))) throw httpError(403, 'Invoice outside assigned dealer');
  const branches = scopedBranches(req.actor);
  if (branches && (!invoice.branchId || !branches.includes(invoice.branchId))) throw httpError(403, 'Invoice outside assigned branch');
  if (req.actor?.actorRole === 'customer' && String(invoice.customerId) !== String(req.actor.actorId)) {
    throw httpError(403, 'Forbidden');
  }
  res.json(applyRoleMasking(invoice, req.actor?.actorRole));
}));
