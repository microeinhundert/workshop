import { NodeServices } from '@effect/platform-node';
import { assert, describe, it, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { HOUSE_PRESET } from '#src/app/preset.ts';
import { wrapperLint } from '#tests/helpers/wrapper-lint.ts';

/**
 * A module whose piped provide of a layer the rule reports.
 */
const PROVIDED = `
  import { Effect, Layer } from 'effect';

  /**
   * A program.
   */
  export const program = Effect.void.pipe(Effect.provide(Layer.empty));
`;

/**
 * The same module without the provide, as a control that the report comes from the rule.
 */
const WITHOUT_PROVIDE = `
  import { Effect } from 'effect';

  /**
   * A program.
   */
  export const program = Effect.void;
`;

describe('the strict-effect-provide entry of the preset', () => {
  it('is an error, since the playbook cites it as the rule that keeps a piped Effect.provide(layer) at an entry point', () => {
    assert.strictEqual(HOUSE_PRESET.rules?.['effecttsgo/strict-effect-provide'], 'error');
  });

  it('is joined by house/no-bare-layer-provide as an error, which reports the bare form the effecttsgo rule misses', () => {
    assert.strictEqual(HOUSE_PRESET.rules?.['house/no-bare-layer-provide'], 'error');
  });

  layer(NodeServices.layer)('run through the effect-tsgo wrapper, the only seam that loads the effecttsgo plugin', (wrapped) => {
    wrapped.effect(
      'reports Effect.void.pipe(Effect.provide(layer))',
      () => {
        return Effect.gen(function* () {
          const run = yield* wrapperLint(PROVIDED);

          assert.include(run.output, 'effecttsgo(strict-effect-provide)');
        });
      },
      60_000,
    );

    wrapped.effect(
      'reports nothing for the same module without the provide',
      () => {
        return Effect.gen(function* () {
          const run = yield* wrapperLint(WITHOUT_PROVIDE);

          assert.notInclude(run.output, 'strict-effect-provide');
        });
      },
      60_000,
    );
  });
});
