import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { hasDeliveryAddress, MailService } from './mail.service';

const minute = 60_000;
const maxAttempts = 8;

@Injectable()
export class PackageRetirementMailWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(PackageRetirementMailWorker.name);
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<void>;
  private stopping = false;

  constructor(private readonly prisma: PrismaService, private readonly mail: MailService, private readonly config: ConfigService) {}

  onApplicationBootstrap() {
    if (!this.config.get('MAIL_USER') || !this.config.get('MAIL_PASS')) return;
    const tick = () => {
      this.running ??= this.deliverDue()
        .catch(() => this.log.error('Unable to process package retirement notices'))
        .finally(() => { this.running = undefined; });
    };
    this.timer = setInterval(tick, 15_000);
    this.timer.unref();
    tick();
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearInterval(this.timer);
    await this.running;
  }

  private async deliverDue() {
    const due = await this.prisma.packageRetirementNotice.findMany({
      where: { availableAt: { lte: new Date() } },
      include: { package: { select: { name: true } } },
      orderBy: [{ availableAt: 'asc' }, { id: 'asc' }],
      take: 20,
    });

    for (const notice of due) {
      if (this.stopping) break;
      const leaseToken = randomUUID();
      const claim = await this.prisma.packageRetirementNotice.updateMany({
        where: { id: notice.id, availableAt: notice.availableAt, leaseToken: notice.leaseToken },
        data: { availableAt: new Date(Date.now() + 5 * minute), leaseToken, attempts: { increment: 1 } },
      });
      if (!claim.count) continue;

      const customer = await this.prisma.customer.findUnique({ where: { id: notice.customerId }, select: { email: true } });
      let nextAttempt: Date | null = null;
      let lastError: string | null = null;
      let sentAt: Date | null = null;
      let rateLimited = false;
      if (notice.attempts >= maxAttempts) {
        lastError = 'smtp_retry_limit_reached';
      } else if (!hasDeliveryAddress(customer?.email)) {
        lastError = 'customer_email_unavailable';
      } else {
        try {
          await this.mail.sendPackageRetirement(customer.email.trim(), notice.package.name, notice.id);
          sentAt = new Date();
        } catch (error) {
          const failure = error as { responseCode?: number; response?: string; message?: string };
          rateLimited = /too many messages|rate limit|sending limit/i.test(failure.response || failure.message || '');
          const code = Number(failure.responseCode);
          lastError = rateLimited ? 'smtp_sender_rate_limited' : code ? `smtp_${code}` : 'smtp_connection_failed';
          if (notice.attempts + 1 < maxAttempts && (rateLimited || !code || code < 500)) {
            nextAttempt = new Date(Date.now() + (rateLimited ? 65 : Math.min(5 * 2 ** notice.attempts, 240)) * minute);
          }
        }
      }
      await this.prisma.packageRetirementNotice.updateMany({
        where: { id: notice.id, leaseToken },
        data: { availableAt: nextAttempt, leaseToken: null, sentAt, lastError },
      });
      if (rateLimited) {
        const resumeAt = new Date(Date.now() + 65 * minute);
        await this.prisma.packageRetirementNotice.updateMany({
          where: { leaseToken: null, availableAt: { lte: resumeAt } },
          data: { availableAt: resumeAt },
        });
        break;
      }
    }
  }
}
