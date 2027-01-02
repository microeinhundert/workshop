import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { Beat } from '#src/shared/model/show-measures.ts';
import { ScoreId } from '#src/shared/model/track-ids.ts';
import { answered, bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { againstRemote } from '#tests/helpers/scripted-stage.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';

describe('Stage remote flashes left out', () => {
  it.effect('reads which flashes of the Score are left out, by their Clips and beats', () => {
    return Effect.gen(function* () {
      const answer = yield* readJson(
        '{"ReturnValue": {"Score": "48a760728fc6880c2d87bfc371b7142e359a7eb48e7f254c69ed1d62c3476008", "bIsLooking": false, "Flashes": [{"Clips": ["strobe-hit", "wall-flash"], "TooSoonAfter": ["wall-start"], "Beats": [33, 34.5]}, {"Clips": ["fast"], "TooSoonAfter": [], "Beats": [40.25]}, {"Clips": [], "TooSoonAfter": ["fast"], "Beats": [41]}]}}',
      );

      const { requests, result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.flashesLeftOut;
        },
        () => {
          return answered(200, answer);
        },
      );

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('GetFlashesLeftOut', {})]);
      assert.deepStrictEqual(result, {
        flashes: [
          {
            beats: [Beat.make(33), Beat.make(34.5)],
            clips: ['strobe-hit', 'wall-flash'],
            tooSoonAfter: ['wall-start'],
          },
          {
            beats: [Beat.make(40.25)],
            clips: ['fast'],
          },
          {
            beats: [Beat.make(41)],
            tooSoonAfter: ['fast'],
          },
        ],
        isLooking: false,
        score: ScoreId.make('48a760728fc6880c2d87bfc371b7142e359a7eb48e7f254c69ed1d62c3476008'),
      });
    });
  });

  it.effect('reads an answer without a Score as one that names nothing', () => {
    return Effect.gen(function* () {
      const answer = yield* readJson('{"ReturnValue": {"Score": "", "bIsLooking": false, "Flashes": []}}');

      const { result } = yield* againstRemote(
        (stageRemote) => {
          return stageRemote.flashesLeftOut;
        },
        () => {
          return answered(200, answer);
        },
      );

      assert.deepStrictEqual(result, {
        isLooking: false,
      });
    });
  });
});
