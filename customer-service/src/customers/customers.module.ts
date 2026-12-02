import { NetworkModule } from '../network/network.module';
import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';
import { SentimentModule } from '../sentiment/sentiment.module';

@Module({
  imports: [NetworkModule, AuthModule, SentimentModule, forwardRef(() => BillingModule)],
  controllers: [CustomersController],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}
