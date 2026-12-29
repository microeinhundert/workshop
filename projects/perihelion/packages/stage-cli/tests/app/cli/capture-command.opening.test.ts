import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { OpeningUnplaced } from '#src/features/placement/model/placement-failures.ts';
import { withCapture } from '#tests/helpers/agent-runs.ts';
import { flagRefused, lastLine, runStage } from '#tests/helpers/stage-runs.ts';

layer(NodeServices.layer)('Capture command opening', (it) => {
  it.effect('capture holds a moment of the Opening with --opening and the name of --artist on the wall, and plays on from it with --playing', () => {
    return Effect.gen(function* () {
      const held = yield* runStage(['capture', '--opening', '20', '--artist', 'Björk'], withCapture());
      const played = yield* runStage(['capture', '--opening', '12.5', '--playing'], withCapture());

      assert.include(lastLine(held.lines), '-PerihelionOpening=20 -PerihelionArtist=Björk -PerihelionPaused -AgentMode');
      assert.include(lastLine(played.lines), '-PerihelionOpening=12.5 -AgentMode');
    });
  });

  it.effect('capture fails with OpeningUnplaced for a second of the Show beside one of the Opening and for an artist without it, before anything runs', () => {
    return Effect.gen(function* () {
      const both = yield* runStage(['capture', '--opening', '20', '--time', '4']);
      const nameOnly = yield* runStage(['capture', '--artist', 'Björk']);
      const bothFailure = yield* Effect.flip(Effect.fromResult(both.result));
      const nameFailure = yield* Effect.flip(Effect.fromResult(nameOnly.result));

      deepStrictEqual(
        [bothFailure, nameFailure],
        [
          OpeningUnplaced.make({
            message: 'A run starts either in the Opening, at --opening, or in the Show, at --time: give one of the two.',
          }),
          OpeningUnplaced.make({
            message: 'An --artist is whose name the Opening shows: give --opening, the second of it to start at, too.',
          }),
        ],
      );
      assert.deepStrictEqual([...both.lines, ...nameOnly.lines], []);
    });
  });

  it.effect('capture refuses a name with nothing to see, as start-show does, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--opening', '20', '--artist', '\u200d\u3164']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        flagRefused(['stage', 'capture'], {
          expected: 'Expected something to see, not only white space or characters that show nothing by themselves',
          option: 'artist',
          value: '\u200d\u3164',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('capture refuses a name the engine’s command line would cut short, before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--opening', '20', '--artist', 'A$AP "Rocky"']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        flagRefused(['stage', 'capture'], {
          expected: 'Expected a name without " and $, which the engine’s command line cannot carry',
          option: 'artist',
          value: 'A$AP "Rocky"',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });
});
