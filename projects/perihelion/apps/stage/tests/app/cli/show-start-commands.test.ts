import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect, pipe, String } from 'effect';
import { CliError } from 'effect/cli';

import { againstStage } from '#tests/helpers/remote-stage.ts';
import { flagRefused } from '#tests/helpers/stage-runs.ts';

/**
 * The command these cases refuse a flag of.
 */
const START_SHOW = ['remote', 'start-show'];

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Show start commands', (it) => {
  it.effect('start-show starts the Show with its Opening and the artist’s name as it is written', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['start-show', '--artist', 'Björk & 坂本龍一'], 200, {});
      const expected = yield* readJson('{"Command": {"bHasOpening": true, "Artist": {"Artist": "Björk & 坂本龍一"}}}');

      assert.deepStrictEqual(bodies, [stageCallOf('StartShow', expected)]);
      assert.deepStrictEqual(printed, ['started the Show with its Opening for Björk & 坂本龍一']);
    });
  });

  it.effect('start-show starts with the Opening where no flag is given, and on the first beat with --no-opening', () => {
    return Effect.gen(function* () {
      const opened = yield* againstStage(['start-show'], 200, {});
      const straight = yield* againstStage(['start-show', '--no-opening'], 200, {});
      const withOpening = yield* readJson('{"Command": {"bHasOpening": true}}');
      const without = yield* readJson('{"Command": {"bHasOpening": false}}');

      assert.deepStrictEqual(opened.bodies, [stageCallOf('StartShow', withOpening)]);
      assert.deepStrictEqual(straight.bodies, [stageCallOf('StartShow', without)]);
      assert.deepStrictEqual(straight.printed, ['started the Show with its Opening', 'started the Show on its first beat']);
    });
  });

  it.effect('start-show refuses a name longer than the wall holds, before it asks the stage anything', () => {
    return Effect.gen(function* () {
      const value = pipe('x', String.repeat(121));
      const { bodies, result } = yield* againstStage(['start-show', '--artist', value], 200, {});

      assertFailure(
        result,
        flagRefused(START_SHOW, {
          expected: 'Expected 1 to 120 characters',
          option: 'artist',
          value,
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('start-show counts a name’s letters composed, as the stage does, and refuses a name with nothing to see', () => {
    return Effect.gen(function* () {
      // The Mac writes a file's name so: 61 letters, each of two characters.
      const inPieces = pipe('e\u0301', String.repeat(61));
      const blank = '\u200d\u3164';
      const taken = yield* againstStage(['start-show', '--artist', inPieces], 200, {});
      const refused = yield* againstStage(['start-show', '--artist', blank], 200, {});

      assert.lengthOf(taken.bodies, 1);
      assertFailure(
        refused.result,
        flagRefused(START_SHOW, {
          expected: 'Expected something to see, not only white space or characters that show nothing by themselves',
          option: 'artist',
          value: blank,
        }),
      );
      assert.deepStrictEqual(refused.bodies, []);
    });
  });

  it.effect('start-show names the announcement by its ID, and refuses a path before it asks the stage anything', () => {
    return Effect.gen(function* () {
      const named = yield* againstStage(['start-show', '--announcement', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'], 200, {});
      const path = yield* againstStage(['start-show', '--announcement', '/Users/ada/voice.wav'], 200, {});
      const expected = yield* readJson('{"Command": {"bHasOpening": true, "Announcement": {"Announcement": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}}}');

      assert.deepStrictEqual(named.bodies, [stageCallOf('StartShow', expected)]);
      assertFailure(
        path.result,
        flagRefused(START_SHOW, {
          expected: 'Expected 64 digits, 0 to 9 and a to f',
          option: 'announcement',
          value: '/Users/ada/voice.wav',
        }),
      );
      assert.deepStrictEqual(path.bodies, []);
    });
  });

  it.effect('start-show takes a name that starts with a minus joined with =, and refuses it after a space, where the parser reads flags', () => {
    return Effect.gen(function* () {
      const joined = yield* againstStage(['start-show', '--artist=-M-'], 200, {});
      const spaced = yield* againstStage(['start-show', '--artist', '-M-'], 200, {});
      const failure = yield* Effect.flip(Effect.fromResult(spaced.result));
      const expected = yield* readJson('{"Command": {"bHasOpening": true, "Artist": {"Artist": "-M-"}}}');

      assert.deepStrictEqual(joined.bodies, [stageCallOf('StartShow', expected)]);
      assert.instanceOf(failure, CliError.ShowHelp);
      assert.strictEqual(failure.errors[0]?.message, 'Missing value for flag --artist. Expected: name');
      assert.deepStrictEqual(spaced.bodies, []);
    });
  });

  it.effect('skip-opening ends the Opening with a command that carries nothing', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['skip-opening'], 200, {});
      const expected = yield* readJson('{"Command": {}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SkipOpening', expected)]);
      assert.deepStrictEqual(printed, ['skipped the Opening']);
    });
  });
});
