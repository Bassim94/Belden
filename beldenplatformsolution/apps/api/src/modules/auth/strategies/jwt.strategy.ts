import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AppConfig } from '../../../config/configuration';
import { PrincipalResolverService } from '../services/principal-resolver.service';
import type { AuthenticatedPrincipal } from '../../../common/types/authenticated-principal';

interface AccessTokenPayload {
  sub: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService<AppConfig, true>,
    private readonly principalResolver: PrincipalResolverService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('jwt.accessSecret', { infer: true }),
    });
  }

  /** Return value becomes `request.user` — i.e. the AuthenticatedPrincipal every guard reads. */
  async validate(payload: AccessTokenPayload): Promise<AuthenticatedPrincipal> {
    return this.principalResolver.resolve(payload.sub);
  }
}
