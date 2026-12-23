import { Body, Controller, ForbiddenException, Get, Headers, Post, Query, Req, Res } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { resolveClientIp } from '../../common/utils/source-app.util';
import { WhatsappIntakeService } from './whatsapp-intake.service';
import type { WhatsappWebhookPayload } from './whatsapp-webhook-payload.interface';

/**
 * Unauthenticated by design (Meta calls this, not a logged-in user) — identity instead comes
 * from the inbound WhatsApp phone number, verified against an active Occupancy in
 * WhatsappIntakeService before any ticket is created. @Public() bypasses JwtAuthGuard only;
 * PermissionsGuard is a no-op here since no @RequirePermissions decorator is set.
 */
@ApiExcludeController()
@Controller('integrations/whatsapp')
export class WhatsappIntakeController {
  constructor(private readonly whatsappIntakeService: WhatsappIntakeService) {}

  @Public()
  @Get('webhook')
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ): void {
    if (this.whatsappIntakeService.verifyHandshake(mode, token)) {
      res.status(200).send(challenge);
    } else {
      res.status(403).send('Verification failed');
    }
  }

  @Public()
  @Post('webhook')
  async receive(
    @Body() payload: WhatsappWebhookPayload,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Req() req: RawBodyRequest<Request>,
  ): Promise<{ status: string }> {
    if (!this.whatsappIntakeService.verifySignature(req.rawBody, signature)) {
      throw new ForbiddenException('Invalid signature');
    }
    // Ack fast: classification is cheap rule-based work today, but if it ever gets heavier
    // this should enqueue instead of awaiting inline (Meta expects a prompt 200).
    await this.whatsappIntakeService.handlePayload(payload, resolveClientIp(req));
    return { status: 'ok' };
  }
}
