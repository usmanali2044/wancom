import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { InternalServiceGuard } from '../internal-admin/internal-service.guard';
import { ConnectionsService } from './connections.service';

@Controller('internal/admin/connections')
@UseGuards(InternalServiceGuard)
export class ConnectionsController {
  constructor(private readonly service: ConnectionsService) {}
  @Get('catalog') catalog() { return this.service.catalog(); }
  @Post('submit') submit(@Body() body: any) { return this.service.submit(body); }
  @Post('list') list(@Body() scope: any) { return this.service.list(scope); }
  @Post('summary') summary(@Body() scope: any) { return this.service.summary(scope); }
  @Post(':id/review') review(@Param('id') id: string, @Body() body: any) { return this.service.review(id, body); }
  @Post(':id/install') install(@Param('id') id: string, @Body() scope: any) { return this.service.install(id, scope); }
  @Post(':id/provision') provision(@Param('id') id: string, @Body() body: any) { return this.service.provision(id, body); }
  @Post(':id/invoice-target') invoiceTarget(@Param('id') id: string, @Body() scope: any) { return this.service.invoiceTarget(id, scope); }
}
