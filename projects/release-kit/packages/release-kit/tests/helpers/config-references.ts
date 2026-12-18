import { Effect, Struct } from 'effect';

import { configProblems } from '#src/features/config/model/config-references.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * The problems of a configuration that differs from the valid one by the given fields.
 */
export const problemsWith = (fields: Partial<ReleaseConfigInput>) => {
  return Effect.map(decodedConfig(Struct.assign(VALID_CONFIG, fields)), configProblems);
};

/**
 * A row of the table: a configuration's differing fields and the one problem found in it.
 */
export interface ProblemRow {
  readonly fields: Partial<ReleaseConfigInput>;
  readonly problem: string;
  readonly title: string;
}
