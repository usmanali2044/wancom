import { Injectable, Logger } from '@nestjs/common';
import { SyncService } from '../sync/sync.service';

@Injectable()
export class WebhooksService {
  private readonly log = new Logger(WebhooksService.name);

  constructor(private readonly sync: SyncService) {}

  /** SAS4 webhook → pull authoritative user into Customer DB. */
  async applySas4UserPayload(payload: any) {
    const sas4UserId = Number(payload?.id ?? payload?.user_id ?? payload?.userId ?? payload?.data?.id);
    if (!Number.isFinite(sas4UserId)) return { applied: false, reason: 'no_user_id' };

    try {
      // Always re-fetch from SAS4 API (payload may be incomplete)
      const result = await this.sync.syncOneFromSas4(sas4UserId);
      if (!result.ok) return { applied: false, reason: result.reason || 'sync_failed' };
      return {
        applied: true,
        customerId: result.customerId,
        status: result.status,
        packageId: result.packageId,
      };
    } catch (e: any) {
      this.log.error(`Webhook sync failed for ${sas4UserId}: ${e?.message}`);
      return { applied: false, reason: e?.message || 'error' };
    }
  }
}
