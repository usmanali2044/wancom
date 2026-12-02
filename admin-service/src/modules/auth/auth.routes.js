import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/async-handler.js';
import { authenticate } from '../../middleware/auth.js';
import { browserMode, clearBrowserSession, readBrowserSession, sendSession } from './browser-session.js';
import * as auth from './auth.service.js';

export const authRouter = Router();
authRouter.use(browserMode);

const loginSchema = z.object({ email: z.string().trim().min(3).max(160), password: z.string().min(6).max(512) });
const browserBody = z.object({ sessionId: z.number().int().positive().optional() });
const refreshBody = z.object({ refreshToken: z.string().max(2048) });

function signIn(portal) {
  return asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);
    const session = await auth.login(body.email, body.password, portal, {
      ipAddress: req.ip,
      previousToken: req.browserSession ? readBrowserSession(req) : undefined,
    });
    sendSession(req, res, session);
  });
}

authRouter.post('/login', signIn('staff'));
authRouter.post('/dealer-login', signIn('dealer'));
authRouter.post('/refresh', asyncHandler(async (req, res) => {
  if (req.browserSession) {
    const { sessionId } = browserBody.parse(req.body ?? {});
    return sendSession(req, res, await auth.refresh(readBrowserSession(req), sessionId));
  }
  sendSession(req, res, await auth.refresh(refreshBody.parse(req.body).refreshToken));
}));
authRouter.post('/logout', asyncHandler(async (req, res) => {
  const accessToken = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (req.browserSession) {
    const { sessionId } = browserBody.required().parse(req.body);
    if (await auth.revokeBrowserSession(readBrowserSession(req), sessionId)) clearBrowserSession(req, res);
    return res.json(await auth.logout(undefined, accessToken));
  }
  res.json(await auth.logout(req.body?.refreshToken, accessToken));
}));
authRouter.get('/me', authenticate, (req, res) => res.json(req.user));
authRouter.use((error, req, res, next) => {
  if (error instanceof z.ZodError || (error.status && error.status < 500)) return next(error);
  req.log?.error({ code: error.code }, 'Staff authentication request failed');
  res.status(503).json({ message: 'Sign-in service unavailable' });
});
