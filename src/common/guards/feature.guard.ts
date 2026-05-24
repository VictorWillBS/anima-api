import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FastifyRequest } from 'fastify';
import { REQUIRED_FEATURE_KEY } from '../decorators/requires-feature.decorator';
import { ForbiddenException } from '../exceptions/forbidden.exception';
import { SubscriptionRepository } from '../../modules/subscriptions/subscription.repository';
import { AuthenticatedProfessional } from '../../modules/auth/strategies/jwt.strategy';

interface AuthenticatedRequest extends FastifyRequest {
  user?: AuthenticatedProfessional;
}

@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly subscriptionRepository: SubscriptionRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredFeature = this.reflector.getAllAndOverride<string | undefined>(
      REQUIRED_FEATURE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredFeature) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('Feature access denied', 'FEATURE_NOT_AVAILABLE');
    }

    const features = await this.subscriptionRepository.findFeaturesByProfessionalId(user.id);
    if (!features.includes(requiredFeature)) {
      throw new ForbiddenException(
        `Feature '${requiredFeature}' is not available on your subscription`,
        'FEATURE_NOT_AVAILABLE',
      );
    }

    return true;
  }
}
