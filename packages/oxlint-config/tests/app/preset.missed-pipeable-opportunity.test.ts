import { NodeServices } from '@effect/platform-node';
import { assert, describe, it, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { HOUSE_PRESET } from '#src/app/preset.ts';
import { wrapperLint } from '#tests/helpers/wrapper-lint.ts';

/**
 * A module with Effect calls nested inside-out, which `house/prefer-pipe` reports and `effecttsgo` reports as a missed
 * pipeable opportunity.
 */
const NESTED = `
  import { Effect } from 'effect';

  /**
   * A program.
   */
  export const program = Effect.exit(Effect.scoped(Effect.succeed(1)));
`;

describe('the missed-pipeable-opportunity entry of the preset', () => {
  it('is off, since house/prefer-pipe reports the nested form', () => {
    assert.strictEqual(HOUSE_PRESET.rules?.['effecttsgo/missed-pipeable-opportunity'], 'off');
  });

  layer(NodeServices.layer)('run through the effect-tsgo wrapper, the only seam that loads the effecttsgo plugin', (wrapped) => {
    wrapped.effect(
      'reports the nested form once, as house(prefer-pipe)',
      () => {
        return Effect.gen(function* () {
          const run = yield* wrapperLint(NESTED);

          assert.include(run.output, 'house(prefer-pipe)');
          assert.notInclude(run.output, 'missed-pipeable-opportunity');
        });
      },
      60_000,
    );
  });
});
