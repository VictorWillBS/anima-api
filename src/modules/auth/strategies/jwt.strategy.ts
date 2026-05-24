import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, ExtractJwt } from 'passport-jwt';
import type { FastifyRequest } from 'fastify';
import { Env } from '../../../config/env.schema';

export interface JwtPayload {
  sub: string;
  email: string;
  tierId: string;
}

export interface AuthenticatedProfessional {
  id: string;
  email: string;
  tierId: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(configService: ConfigService<Env, true>) {
    const cookieName = configService.get('JWT_COOKIE_NAME', { infer: true });
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: FastifyRequest) => {
          const cookies = request.cookies as Record<string, string> | undefined;
          return cookies?.[cookieName] ?? null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get('JWT_SECRET', { infer: true }),
    });
  }

  validate(payload: JwtPayload): AuthenticatedProfessional {
    return { id: payload.sub, email: payload.email, tierId: payload.tierId };
  }
}
