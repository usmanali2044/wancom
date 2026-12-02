import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { PackageRetirementMailWorker } from './package-retirement-mail.worker';

@Global()
@Module({
  providers: [MailService, PackageRetirementMailWorker],
  exports: [MailService],
})
export class MailModule {}
