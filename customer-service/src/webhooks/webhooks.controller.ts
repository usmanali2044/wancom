import { Body, Controller, Post } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sync: WebhooksService,
  ) {}

  @Post('sas4')
  async sas4(@Body() payload: any) {
    const sas4UserId = payload?.id ?? payload?.user_id ?? payload?.userId ?? payload?.data?.id ?? null;
    const event = await this.prisma.customerSyncEvent.create({
      data: {
        source: 'webhook',
        eventType: payload?.event ?? payload?.type ?? 'user_update',
        sas4UserId: typeof sas4UserId === 'number' ? sas4UserId : Number(sas4UserId) || null,
        payload,
      },
    });

    const result = await this.sync.applySas4UserPayload(payload);

    await this.prisma.customerSyncEvent.update({
      where: { id: event.id },
      data: {
        processed: true,
        customerId: 'customerId' in result ? result.customerId ?? null : null,
        error: result.applied ? null : ('reason' in result ? result.reason : null),
      },
    });

    return { ok: true, ...result };
  }
}
