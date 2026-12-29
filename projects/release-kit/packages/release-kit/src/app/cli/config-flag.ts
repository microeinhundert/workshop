// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Flag } from 'effect/cli';

/**
 * `--config <path>`: the Project's `release.config.ts`, which every
 * subcommand takes. There is no discovery: the thin workflow passes the path.
 */
export const configFlag = Flag.String('config').pipe(Flag.withDescription("The Project's release configuration, its release.config.ts"));
