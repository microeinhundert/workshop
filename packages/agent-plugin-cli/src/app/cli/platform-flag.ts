import { Flag } from 'effect/cli';

import { PlatformIdSchema } from '#src/features/plugin/model/platform.ts';

/**
 * The flag that names the platform a plugin is for, where its manifest does not tell it apart.
 */
export const platformFlag = Flag.Literals('platform', PlatformIdSchema.literals).pipe(Flag.withDescription('The platform the plugin is for; by default the one whose manifest the folder holds'), Flag.optional);
