import { Global, Module } from '@nestjs/common';
import { Sas4Client } from './sas4.client';

@Global()
@Module({
  providers: [Sas4Client],
  exports: [Sas4Client],
})
export class Sas4Module {}
