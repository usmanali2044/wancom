import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CustomerSupportController, InternalSupportController } from './support.controller';
import { SupportService } from './support.service';

@Module({ imports: [AuthModule], controllers: [CustomerSupportController, InternalSupportController], providers: [SupportService] })
export class SupportModule {}
