import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Array, Effect, Exit, Inspectable, Option, Struct } from 'effect';

import { PresetName } from '#src/shared/model/colour-preset.ts';
import type { RemoteResponse } from '#src/shared/model/remote-control.ts';
import { recordedSpans } from '#tests/helpers/recorded-spans.ts';
import { answered } from '#tests/helpers/scripted-remote-control.ts';
import { accepted, againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * The name of a colour no span may hold.
 */
const PRIVATE_NAME = PresetName.make('Midsummer');

/**
 * The spans of removing the colour of the private name on a stage that answers as given.
 */
const spansOfRemoving = (answer: () => RemoteResponse) => {
  return recordedSpans(
    againstRemote((stageRemote) => {
      return stageRemote.removeColourPresets({
        names: [PRIVATE_NAME],
      });
    }, answer),
  );
};

describe('Spans of the stage remote', () => {
  it.effect('names the function a command calls, its operation and that it was taken', () => {
    return Effect.gen(function* () {
      const { spans } = yield* spansOfRemoving(accepted);

      assert.deepStrictEqual(
        Array.head(spans),
        Option.some({
          attributes: {
            'sentry.op': 'rpc',
            'stage.function': 'RemoveColorPresets',
            'stage.outcome': 'Success',
          },
          name: 'StageRemote.removeColourPresets',
        }),
      );
    });
  });

  it.effect('holds the tag of a failure and nothing of the command the stage refused', () => {
    return Effect.gen(function* () {
      const { exit, spans } = yield* spansOfRemoving(() => {
        return answered(403, {
          errorMessage: `No colour is called ${PRIVATE_NAME}`,
          field: 'Command.Names[0]',
        });
      });

      assertSome(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), 'RemoteCommandRefused');
      assert.strictEqual(spans[0]?.attributes['stage.outcome'], 'RemoteCommandRefused');
      assert.notInclude(Inspectable.toStringUnknown(spans), PRIVATE_NAME);
    });
  });

  it.effect('holds the tag of the failure of an answer the client cannot read', () => {
    return Effect.gen(function* () {
      const { spans } = yield* recordedSpans(
        againstRemote((stageRemote) => {
          return stageRemote.readProperty('View');
        }, accepted),
      );

      assert.deepStrictEqual(spans[0]?.attributes, {
        'sentry.op': 'rpc',
        'stage.outcome': 'RemoteAnswerUnreadable',
        'stage.property': 'View',
      });
    });
  });

  it.effect('gives every other operation its operation and outcome too', () => {
    return Effect.gen(function* () {
      const { spans } = yield* recordedSpans(
        againstRemote((stageRemote) => {
          return Effect.all([stageRemote.nextAct, Effect.exit(stageRemote.state), Effect.exit(stageRemote.info)], {
            concurrency: 1,
          });
        }, programmed('NoneHeldBack')),
      );

      const outcomes = Array.map(spans, ({ attributes, name }) => {
        return [name, attributes['sentry.op'], attributes['stage.outcome']];
      });

      assert.deepStrictEqual(outcomes, [
        ['StageRemote.nextAct', 'rpc', 'Success'],
        ['StageRemote.checkOwnVersion', 'rpc', 'Success'],
        ['StageRemote.state', 'rpc', 'RemoteAnswerUnreadable'],
        ['StageRemote.info', 'rpc', 'RemoteAnswerUnreadable'],
      ]);
    });
  });
});
