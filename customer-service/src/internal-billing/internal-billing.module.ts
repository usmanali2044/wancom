import { NetworkModule } from '../network/network.module';
import { Module } from '@nestjs/common';
import { InternalBillingController } from './internal-billing.controller';
import { InternalBillingService } from './internal-billing.service';

@Module({
  imports: [NetworkModule],
  controllers: [InternalBillingController],
  providers: [InternalBillingService],
  exports: [InternalBillingService],
})
export class InternalBillingModule {}
