import { BadRequestException, Body, Controller, Get, Header, Post, Patch, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CustomersService } from './customers.service';

@Controller('api/customer')
@UseGuards(JwtAuthGuard)
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get('config')
  config() {
    return this.customers.config();
  }

  @Get('addon-types')
  addonTypes() {
    return this.customers.addonCatalog();
  }

  @Get('me')
  me(@Req() req: any) {
    return this.customers.me(req.user.sub);
  }

  @Patch('me')
  updateMe(@Req() req: any, @Body() body: { phone?: string; email?: string; address?: string; city?: string }) {
    return this.customers.updateMe(req.user.sub, body);
  }

  @Get('packages')
  packages() {
    return this.customers.packages();
  }

  @Post('me/upgrade')
  upgrade(@Req() req: any, @Body() body: { packageId: number }) {
    return this.customers.upgrade(req.user.sub, body.packageId);
  }

  @Post('me/renewal')
  renewal(@Req() req: any) {
    return this.customers.renewal(req.user.sub);
  }

  @Get('me/service-requests')
  serviceRequests(@Req() req: any) {
    return this.customers.serviceRequests(req.user.sub);
  }

  @Get('me/usage')
  usage(@Req() req: any) {
    return this.customers.usage(req.user.sub);
  }

  @Get('me/history')
  history(@Req() req: any) {
    return this.customers.history(req.user.sub);
  }

  @Get('me/addons')
  addons(@Req() req: any) {
    return this.customers.addons(req.user.sub);
  }

  @Post('me/addons')
  requestAddon(@Req() req: any, @Body() body: { addonCode: string }) {
    return this.customers.requestAddon(req.user.sub, body.addonCode);
  }

  @Get('me/devices')
  devices(@Req() req: any) {
    return this.customers.devices(req.user.sub);
  }

  @Get('me/speed-tests')
  speedTests(@Req() req: any) {
    return this.customers.speedTests(req.user.sub);
  }

  @Post('me/speed-tests')
  saveSpeedTest(
    @Req() req: any,
    @Body() body: { pingMs?: number; downloadMbps: number; uploadMbps: number },
  ) {
    return this.customers.saveSpeedTest(req.user.sub, body);
  }

  @Get('me/complaints')
  complaints(@Req() req: any) {
    return this.customers.complaints(req.user.sub);
  }

  @Get('me/feedback')
  feedback(@Req() req: any) {
    return this.customers.complaints(req.user.sub);
  }

  @Post('me/complaints')
  createComplaint(
    @Req() req: any,
    @Body() body: { feedbackType: string; serviceCode?: string; body: string },
  ) {
    return this.customers.createFeedback(req.user.sub, body);
  }

  @Post('me/feedback')
  createFeedback(
    @Req() req: any,
    @Body() body: { feedbackType: string; serviceCode?: string; body: string },
  ) {
    return this.customers.createFeedback(req.user.sub, body);
  }

  @Get('me/session')
  session(@Req() req: any) {
    return this.customers.session(req.user.sub);
  }

  @Get('me/bill')
  async bill(@Req() req: any) {
    // Prefer Billing Service via dedicated proxy path semantics; keep estimate fallback here.
    return this.customers.billFromBillingOrEstimate(req.user.sub);
  }

  @Post('me/devices')
  registerDevice(
    @Req() req: any,
    @Body() body: { serial?: string; model?: string; mac?: string; deviceType?: 'onu' | 'router' | 'other' },
  ) {
    return this.customers.registerDevice(req.user.sub, body);
  }

  /** Binary download for live speed-test (client measures time). */
  @Get('me/speed-download')
  @Header('Cache-Control', 'no-store')
  speedDownload(@Query('bytes') bytes: string | undefined, @Res() res: Response) {
    const n = Math.min(Math.max(parseInt(bytes || '1000000', 10) || 1000000, 100000), 5000000);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(n));
    const chunk = Buffer.alloc(64 * 1024, 0x61);
    let sent = 0;
    while (sent < n) {
      const size = Math.min(chunk.length, n - sent);
      res.write(chunk.subarray(0, size));
      sent += size;
    }
    res.end();
  }

  /** Upload sink for live speed-test (client measures time). */
  @Post('me/speed-upload')
  speedUpload(@Body() body: { blob?: string }) {
    return { ok: true, bytes: body?.blob?.length ?? 0 };
  }

  @Post('me/password')
  async changePassword(
    @Req() req: any,
    @Body() body: { currentPassword: string; newPassword: string },
  ) {
    if (!body?.currentPassword || !body?.newPassword) {
      throw new BadRequestException('currentPassword and newPassword required');
    }
    if (body.newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters');
    }
    try {
      return await this.customers.changePassword(req.user.sub, body.currentPassword, body.newPassword);
    } catch (e: any) {
      throw new BadRequestException(e?.message ?? 'Password change failed');
    }
  }
}
