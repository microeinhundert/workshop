import type { Digest, SecureRandom } from 'effect/crypto';

import type { StudioService } from '#src/app/lib/studio-service.ts';
import type { UserData, UserPorts } from '#src/app/lib/user-data.ts';
import type { SchemaMigrations } from '#src/shared/model/schema-migrations.ts';

/**
 * What a program on the Studio facade needs: the facade itself and the repositories of the signed-in user.
 */
export type StudioRequirements = StudioService | UserPorts;
