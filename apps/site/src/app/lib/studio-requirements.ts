import type { Digest, SecureRandom } from 'effect/crypto';

import type { StudioService } from '#src/app/lib/studio-service.ts';
import type { UserData, UserPorts } from '#src/app/lib/user-data.ts';
import type { R2Copies } from '#src/app/r2-copy/model/r2-copy.ts';
import type { SchemaMigrations } from '#src/shared/model/schema-migrations.ts';

/**
 * What a program on the Studio facade needs: the facade itself and the repositories of the signed-in user.
 */
export type StudioRequirements = StudioService | UserPorts;

/**
 * The application services an inbound request runs on: the global facade, the request's repository opener, its
 * schema migrations and R2 copy, the randomness that names a reported defect and the digests the operator endpoints
 * compare migration tokens by.
 */
export type RequestServices = Digest.Digest | R2Copies | SchemaMigrations | SecureRandom.SecureRandom | StudioService | UserData;
