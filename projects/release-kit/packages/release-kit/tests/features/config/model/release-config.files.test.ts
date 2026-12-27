import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { configProblems } from '#src/features/config/model/config-references.ts';
import { ReleaseConfigSchema } from '#src/features/config/model/release-config.ts';
import { FILES_CONFIGURATIONS } from '#tests/helpers/files-configurations.ts';

describe('Configurations with files targets', () => {
  it.effect.each(FILES_CONFIGURATIONS)('takes $title', ({ config }) => {
    return Effect.gen(function* () {
      const decoded = yield* Schema.decodeEffect(ReleaseConfigSchema, {
        onExcessProperty: 'error',
      })(config);

      assert.deepStrictEqual(decoded, config);
      assert.deepStrictEqual(configProblems(decoded), []);
    });
  });

  it.effect('refuses a target without a file', () => {
    return Effect.gen(function* () {
      const error = yield* Schema.decodeEffect(ReleaseConfigSchema)({
        lanes: {
          prod: {
            approval: false,
            source: 'release',
          },
        },
        name: 'widgets',
        targets: [
          {
            files: [],
            kind: 'files',
            workspace: '@acme/widgets',
          },
        ],
        verify: {
          workflow: 'ci.yml',
        },
      }).pipe(Effect.flip);

      assert.include(error.message, '`files` names no file: name at least one, or remove the target');
    });
  });
});
