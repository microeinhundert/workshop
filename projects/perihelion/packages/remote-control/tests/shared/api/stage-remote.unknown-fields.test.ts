import { assert, describe, it } from '@effect/vitest';
import { Effect, Struct } from 'effect';

import type { StageRemote } from '#src/shared/api/stage-remote.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { ScreenEffect } from '#src/shared/model/screen-effect.ts';
import { LayerName } from '#src/shared/model/screen-measures.ts';
import { againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * A field no command has.
 */
const STRAY = {
  stray: 1,
};

/**
 * The bodies of the requests an operation sends, and what it fails with.
 */
const refusalOf = Effect.fnUntraced(function* <
  Value,
  Failure extends {
    readonly message: string;
  },
>(operation: (stageRemote: StageRemote['Service']) => Effect.Effect<Value, Failure>) {
  const { requests, result } = yield* againstRemote((stageRemote) => {
    return Effect.flip(operation(stageRemote));
  }, programmed('NoneHeldBack'));

  return {
    message: result.message,
    sent: requests.length,
  };
});

describe('Stage remote commands with a field the stage does not know', () => {
  it.effect('are refused and not sent where an effect gives what its kind does not read', () => {
    return Effect.gen(function* () {
      const glitch = ScreenEffect.make({
        kind: 'glitch',
      });

      const effect = Struct.assign(glitch, STRAY);

      const { message, sent } = yield* refusalOf((stageRemote) => {
        return stageRemote.setScreens({
          uses: [
            {
              layers: [
                {
                  effects: [effect],
                  generator: 'rings',
                  name: LayerName.make('Rings'),
                },
              ],
            },
          ],
        });
      });

      assert.include(message, '["stray"]');
      assert.strictEqual(sent, 0);
    });
  });

  it.effect('are refused and not sent where a head’s channel or an optional group of the show has it', () => {
    return Effect.gen(function* () {
      const channel = {
        values: [Level.make(1)],
        ...STRAY,
      };

      const clock = {
        ...STRAY,
      };

      const heads = yield* refusalOf((stageRemote) => {
        return stageRemote.setFixtures({
          fixtures: [
            {
              group: 'rails',
              parameters: {
                dimmer: channel,
              },
            },
          ],
        });
      });

      const show = yield* refusalOf((stageRemote) => {
        return stageRemote.setShow({
          // @ts-expect-error The clock has no such field.
          clock,
        });
      });

      assert.include(heads.message, '["stray"]');
      assert.strictEqual(heads.sent, 0);
      assert.include(show.message, '["stray"]');
      assert.strictEqual(show.sent, 0);
    });
  });
});
