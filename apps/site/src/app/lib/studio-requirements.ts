import type { SecureRandom } from 'effect/crypto';

import type { StudioService } from '#src/app/lib/studio-service.ts';
import type { UserData, UserPorts } from '#src/app/lib/user-data.ts';

/**
 * What a program on the Studio facade needs: the facade itself and the repositories of the signed-in user.
 */
export type StudioRequirements = StudioService | UserPorts;

/**
 * The application services an inbound request runs on: the global facade, the request's repository opener and the
 * randomness that names a reported defect.
 */
export type RequestServices = SecureRandom.SecureRandom | StudioService | UserData;
