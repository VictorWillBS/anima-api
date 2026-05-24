import { Injectable } from '@nestjs/common';

// Stub implementation — full version with DB lookup is in MVP 1.
// Returns a deterministic feature list: all features for any professional in dev/test.
@Injectable()
export class SubscriptionRepository {
  async findFeaturesByProfessionalId(_id: string): Promise<string[]> {
    return ['patients.unlimited', 'appointments.basic', 'clinical_notes.access'];
  }
}
