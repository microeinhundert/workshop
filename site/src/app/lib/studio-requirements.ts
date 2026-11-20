import type { SecureRandom } from 'effect/crypto';

import type { StudioService } from '@/app/lib/studio-service';
import type { UserData, UserPorts } from '@/app/lib/user-data';

/**
 * What a program on the Studio facade needs: the facade itself and the repositories of the signed-in user.
 */
export type StudioRequirements = StudioService | UserPorts;

/**
 * The application services an inbound request runs on: the global facade, the request's repository opener and the
 * randomness that names a reported defect.
 */
export type RequestServices = SecureRandom.SecureRandom | StudioService | UserData;
