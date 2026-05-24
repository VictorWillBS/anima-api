import { Global, Module } from '@nestjs/common';
import { SubscriptionRepository } from './subscription.repository';

@Global()
@Module({
  providers: [SubscriptionRepository],
  exports: [SubscriptionRepository],
})
export class SubscriptionsModule {}
