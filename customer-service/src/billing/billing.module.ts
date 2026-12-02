import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingClient } from './billing.client';
import { BillingProxyController } from './billing-proxy.controller';

@Module({
  imports: [AuthModule],
  controllers: [BillingProxyController],
  providers: [BillingClient],
  exports: [BillingClient],
})
export class BillingModule {}
