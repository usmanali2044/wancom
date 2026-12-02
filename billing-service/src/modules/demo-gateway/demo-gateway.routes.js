import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { httpError } from '../../middleware/error-handler.js';
import { processDemoResult, verifyDemoSignature } from '../payments/payments.service.js';

export const demoGatewayRouter = Router();

/**
 * Simulated provider webhook. Signature is required.
 * Body: { paymentId, outcome, providerReference }
 * Header: x-demo-signature = HMAC-SHA256(JSON body)
 */
demoGatewayRouter.post('/webhook', asyncHandler(async (req, res) => {
  const signature = req.headers['x-demo-signature'];
  const payload = {
    paymentId: Number(req.body.paymentId),
    outcome: req.body.outcome,
    providerReference: req.body.providerReference,
  };
  if (!verifyDemoSignature(payload, signature)) {
    throw httpError(401, 'Invalid demo webhook signature', 'INVALID_SIGNATURE');
  }
  const result = await processDemoResult({
    paymentId: payload.paymentId,
    outcome: payload.outcome,
    signature,
    rawPayload: payload,
  });
  res.json({ ok: true, ...result });
}));
