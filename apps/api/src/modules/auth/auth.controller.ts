import { Body, Controller, HttpCode, HttpStatus, Post, Req, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedPrincipal } from '../../common/types/authenticated-principal';
import { resolveClientIp, resolveSourceApp } from '../../common/utils/source-app.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';
import { LoginPasswordDto } from './dto/login-password.dto';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('login/password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with email + password (web portals)' })
  loginPassword(@Body() dto: LoginPasswordDto, @Req() req: Request) {
    return this.authService.loginWithPassword(dto.email, dto.password, {
      ipAddress: resolveClientIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      sourceApp: resolveSourceApp(req),
    });
  }

  @Post('otp/request')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request an OTP for the given email/mobile (resident app primary path)' })
  async requestOtp(@Body() dto: RequestOtpDto) {
    await this.authService.requestOtp(dto.identifier);
    return { message: 'If this identifier is registered, a verification code has been sent.' };
  }

  @Post('otp/verify')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify an OTP and receive access/refresh tokens' })
  verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    return this.authService.verifyOtpAndLogin(dto.identifier, dto.code, {
      ipAddress: resolveClientIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      sourceApp: resolveSourceApp(req),
    });
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate a refresh token for a new access/refresh token pair' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refresh(dto.refreshToken, {
      ipAddress: resolveClientIp(req),
      userAgent: req.headers['user-agent'] ?? null,
    });
  }

  @Post('logout')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a single refresh token (sign out this device)' })
  async logout(@Body() dto: RefreshTokenDto): Promise<void> {
    await this.authService.logout(dto.refreshToken);
  }

  @Post('logout-all')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke every refresh token for the current user (sign out everywhere)' })
  async logoutAll(@CurrentUser() principal: AuthenticatedPrincipal): Promise<void> {
    await this.authService.logoutAll(principal.userId);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Current principal + display info: name, email, organization, roles, permissions' })
  async me(@CurrentUser() principal: AuthenticatedPrincipal) {
    const user = await this.prisma.user.findUnique({
      where: { id: principal.userId },
      select: { fullName: true, email: true, phone: true },
    });
    return { ...principal, fullName: user?.fullName ?? null, email: user?.email ?? null, phone: user?.phone ?? null };
  }
}
