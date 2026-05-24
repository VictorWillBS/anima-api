import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { UnauthorizedException } from '../exceptions/unauthorized.exception';
import { AuthenticatedProfessional } from '../../modules/auth/strategies/jwt.strategy';

interface AuthenticatedRequest extends FastifyRequest {
  user?: AuthenticatedProfessional;
}

export const CurrentProfessional = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedProfessional => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) {
      throw new UnauthorizedException('Authentication required');
    }
    return request.user;
  },
);
