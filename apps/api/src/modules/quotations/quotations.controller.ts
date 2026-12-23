import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permission } from '@belden/shared-types';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveClientIp, resolveSourceApp } from '../../common/utils/source-app.util';
import { QuotationsService } from './quotations.service';
import { InviteProvidersDto } from './dto/invite-providers.dto';
import { RespondQuotationRequestDto } from './dto/respond-quotation-request.dto';
import { SubmitQuotationDto } from './dto/submit-quotation.dto';
import { RequestRevisionDto } from './dto/request-revision.dto';
import { ApproveQuotationDto } from './dto/approve-quotation.dto';
import { RejectQuotationDto } from './dto/reject-quotation.dto';

@ApiTags('quotations')
@ApiBearerAuth()
@Controller('requests/:requestId')
export class RequestQuotationsController {
  constructor(private readonly quotations: QuotationsService) {}

  @Get('eligible-providers')
  @RequirePermissions(Permission.QUOTATION_REQUEST)
  @ApiOperation({ summary: 'List approved service providers covering this requests service category' })
  eligibleProviders(@CurrentUser() principal: AuthenticatedPrincipal, @Param('requestId') requestId: string) {
    return this.quotations.eligibleProviders(principal, requestId);
  }

  @Post('quotation-requests')
  @RequirePermissions(Permission.QUOTATION_REQUEST)
  @ApiOperation({ summary: 'Invite one or more service providers to quote on a request' })
  invite(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('requestId') requestId: string,
    @Body() dto: InviteProvidersDto,
    @Req() req: Request,
  ) {
    return this.quotations.inviteProviders(principal, requestId, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Get('quotation-requests')
  @RequirePermissions(Permission.QUOTATION_REVIEW)
  @ApiOperation({ summary: 'List quotation invitations (+ submitted quotations) for a request' })
  list(@CurrentUser() principal: AuthenticatedPrincipal, @Param('requestId') requestId: string) {
    return this.quotations.listForRequest(principal, requestId);
  }

  @Get('quotations/compare')
  @RequirePermissions(Permission.QUOTATION_REVIEW)
  @ApiOperation({ summary: 'Compare the latest quotation from each invited provider' })
  compare(@CurrentUser() principal: AuthenticatedPrincipal, @Param('requestId') requestId: string) {
    return this.quotations.compareForRequest(principal, requestId);
  }
}

@ApiTags('quotations')
@ApiBearerAuth()
@Controller('quotation-requests')
export class QuotationRequestsController {
  constructor(private readonly quotations: QuotationsService) {}

  @Get()
  @RequirePermissions(Permission.QUOTATION_SUBMIT)
  @ApiOperation({ summary: "Provider's own inbox of quotation invitations" })
  listMine(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.quotations.listMine(principal);
  }

  @Post(':id/respond')
  @RequirePermissions(Permission.QUOTATION_SUBMIT)
  @ApiOperation({ summary: 'Provider accepts or declines an invitation to quote' })
  respond(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: RespondQuotationRequestDto,
    @Req() req: Request,
  ) {
    return this.quotations.respond(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post(':id/quotations')
  @RequirePermissions(Permission.QUOTATION_SUBMIT)
  @ApiOperation({ summary: 'Provider submits a quotation (totals computed server-side)' })
  submit(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: SubmitQuotationDto,
    @Req() req: Request,
  ) {
    return this.quotations.submit(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }
}

@ApiTags('quotations')
@ApiBearerAuth()
@Controller('quotations/:id')
export class QuotationsController {
  constructor(private readonly quotations: QuotationsService) {}

  @Get()
  @RequirePermissions(Permission.QUOTATION_REVIEW)
  @ApiOperation({ summary: 'Get a single quotation' })
  findOne(@CurrentUser() principal: AuthenticatedPrincipal, @Param('id') id: string) {
    return this.quotations.findOne(principal, id);
  }

  @Post('request-revision')
  @RequirePermissions(Permission.QUOTATION_REVIEW)
  @ApiOperation({ summary: 'Ask the provider to revise and resubmit a quotation' })
  requestRevision(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: RequestRevisionDto,
    @Req() req: Request,
  ) {
    return this.quotations.requestRevision(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post('submit-for-approval')
  @RequirePermissions(Permission.QUOTATION_REVIEW)
  @ApiOperation({ summary: 'Route a submitted quotation to its approver per the ApprovalPolicy band' })
  submitForApproval(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.quotations.submitForApproval(principal, id, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post('approve')
  @RequirePermissions(Permission.QUOTATION_APPROVE)
  @ApiOperation({ summary: 'Approve a quotation under review (band-gated unless SSA/ADM)' })
  approve(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: ApproveQuotationDto,
    @Req() req: Request,
  ) {
    return this.quotations.approve(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }

  @Post('reject')
  @RequirePermissions(Permission.QUOTATION_APPROVE)
  @ApiOperation({ summary: 'Reject a quotation under review (band-gated unless SSA/ADM)' })
  reject(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() dto: RejectQuotationDto,
    @Req() req: Request,
  ) {
    return this.quotations.reject(principal, id, dto, resolveSourceApp(req), resolveClientIp(req));
  }
}

@ApiTags('quotations')
@ApiBearerAuth()
@Controller('quotations')
export class QuotationApprovalsController {
  constructor(private readonly quotations: QuotationsService) {}

  @Get('pending-approvals')
  @RequirePermissions(Permission.QUOTATION_APPROVE)
  @ApiOperation({ summary: "Quotations awaiting the signed-in principal's own approval decision" })
  pendingApprovals(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.quotations.listPendingApprovals(principal);
  }
}
