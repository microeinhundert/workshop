// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { startedDialog } from '#src/features/views/lib/started-dialog.ts';

/**
 * The fields of the started dialog a Scene relies on.
 */
const StartedSchema = Schema.Struct({
  mounted: Schema.Boolean,
  openMethod: Schema.String,
  started: Schema.Boolean,
});

describe('Started dialog', () => {
  it.effect('decodes the model of a dialog opened by the mouse past its start', () => {
    return Effect.gen(function* () {
      const model = yield* startedDialog;
      const started = yield* Schema.decodeUnknownEffect(StartedSchema)(model);

      assert.deepStrictEqual(started, {
        mounted: true,
        openMethod: 'mouse',
        started: true,
      });
    });
  });
});
