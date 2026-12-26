import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { InvoiceStatus } from '@prisma/client';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveClientIp, resolveSourceApp } from '../../common/utils/source-app.util';
import { InvoicesService } from './invoices.service';
import { SubmitInvoiceDto } from './dto/submit-invoice.dto';
import { RejectInvoiceDto } from './dto/reject-invoice.dto';
import { RecordPaymentDto } from './dto/record-payment.dto';

@ApiTags('invoices')
@ApiBearerAuth()
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  @RequirePermissions(Permission.INVOICE_VIEW)
  @ApiOperation({ summary: 'List invoices visible to the signed-in principal' })
  list(@CurrentUser() principal: AuthenticatedPrincipal, @Query('status') status?: InvoiceStatus) {
    return this.invoices.list(principal, { status });
  }

  @Get(':id')
  @RequirePermissions(Permission.INVOICE_VIEW)
  @ApiOperation({ summary: 'Get a single invoice' })
  findOne(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string) {
    return this.invoices.findOne(principal, id);
  }

  @Post()
  @RequirePermissions(Permission.INVOICE_SUBMIT)
  @ApiOperation({ summary: 'Submit an invoice for a completed work order' })
  submit(@CurrentUser() principal: AuthenticatedPrincipal, @Body() dto: SubmitInvoiceDto, @Req() req: Request) {
    return this.invoices.submit(principal, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Patch(':id/approve')
  @RequirePermissions(Permission.INVOICE_APPROVE)
  @ApiOperation({ summary: 'Approve a submitted invoice' })
  approve(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string, @Req() req: Request) {
    return this.invoices.approve(principal, id, resolveSourceApp(req), resolveClientIp(req));
  }

  @Patch(':id/reject')
  @RequirePermissions(Permission.INVOICE_APPROVE)
  @ApiOperation({ summary: 'Reject a submitted invoice' })
  reject(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: RejectInvoiceDto,
    @Req() req: Request,
  ) {
    return this.invoices.reject(principal, id, dto.reason, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post(':id/payments')
  @RequirePermissions(Permission.INVOICE_APPROVE)
  @ApiOperation({ summary: 'Record a manual payment against an approved invoice' })
  recordPayment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: RecordPaymentDto,
    @Req() req: Request,
  ) {
    return this.invoices.recordPayment(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post('overdue-sweep')
  @RequirePermissions(Permission.INVOICE_APPROVE)
  @ApiOperation({ summary: 'Manually trigger the invoice overdue sweep (also runs daily)' })
  sweep() {
    return this.invoices.sweepOverdue();
  }
}
