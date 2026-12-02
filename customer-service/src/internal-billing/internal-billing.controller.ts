import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { InternalServiceGuard } from '../internal-admin/internal-service.guard';
import { InternalBillingService } from './internal-billing.service';

@Controller('internal/billing')
@UseGuards(InternalServiceGuard)
export class InternalBillingController {
  constructor(private readonly service: InternalBillingService) {}

  @Get('customers')
  listCustomers(@Query() query: Record<string, string>) {
    return this.service.listCustomers({
      page: Number(query.page) || 1,
      pageSize: Number(query.pageSize) || 100,
      cities: this.parseCities(query.cities || query.city),
    });
  }

  @Get('customers/:id/billing-snapshot')
  billingSnapshot(@Param('id') id: string) {
    return this.service.billingSnapshot(Number(id));
  }

  @Patch('customers/:id/service-status')
  serviceStatus(@Param('id') id: string, @Body() body: any) {
    return this.service.updateServiceStatus(Number(id), body);
  }

  @Post('customers/:id/initial-invoice')
  registerInitialInvoice(@Param('id') id: string, @Body('invoiceId') invoiceId: number) {
    return this.service.registerInitialInvoice(Number(id), invoiceId);
  }

  @Post('customers/:id/renewal-applied')
  renewalApplied(@Param('id') id: string, @Body() body: any) {
    return this.service.renewalApplied(Number(id), body);
  }

  private parseCities(value?: string) {
    return value ? value.split(',').map((city) => city.trim()).filter(Boolean) : [];
  }
}
