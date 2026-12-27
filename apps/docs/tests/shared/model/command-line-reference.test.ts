import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, pipe, Struct } from 'effect';

import { decodeCommandLineReference } from '#src/shared/model/command-line-reference.ts';
import { DEMO_GLOBAL_FLAGS } from '#tests/helpers/demo-command-line.ts';

describe('decodeCommandLineReference', () => {
  it.effect('refuses a reference whose flags do not say whether they are on by default or have a negated form, naming the flag', () => {
    return Effect.gen(function* () {
      const withoutDefault = yield* pipe(
        decodeCommandLineReference({
          commands: [],
          globalFlags: Array.map(DEMO_GLOBAL_FLAGS, Struct.omit(['isOnByDefault'])),
        }),
        Effect.flip,
      );

      const withoutNegation = yield* pipe(
        decodeCommandLineReference({
          commands: [],
          globalFlags: Array.map(DEMO_GLOBAL_FLAGS, Struct.omit(['negation'])),
        }),
        Effect.flip,
      );

      assert.include(withoutDefault.message, '["globalFlags"][0]["isOnByDefault"]');
      assert.include(withoutNegation.message, '["globalFlags"][0]["negation"]');
    });
  });
});
