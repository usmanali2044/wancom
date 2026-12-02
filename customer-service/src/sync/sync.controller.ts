import { Controller, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SyncService } from './sync.service';

@Controller('sync')
export class SyncController {
  constructor(
    private readonly sync: SyncService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Full SAS4 → Customer DB reconcile.
   * Header: x-sync-secret: <SYNC_SECRET from .env>
   * Call after panel changes, or from a cron every few minutes.
   */
  @Post('reconcile')
  async reconcile(@Headers('x-sync-secret') secret?: string) {
    const expected = this.config.get<string>('SYNC_SECRET') || 'wancom-sync';
    if (secret !== expected) throw new UnauthorizedException('Bad sync secret');
    return this.sync.reconcileAll();
  }
}
