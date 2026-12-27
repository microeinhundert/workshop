import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { StageCommandRefused } from '#src/features/playback/model/playback-failures.ts';
import { refusalText } from '#src/pages/launcher-page/launcher-commands.ts';
import { CommandFailure, StageNotInstalled } from '#src/pages/launcher-page/launcher-failures.ts';

/**
 * The page's words for a failure, once it has crossed from the Launcher to the page.
 */
const wordsFor = (failure: (typeof CommandFailure)['Type']) => {
  return Effect.map(Schema.encodeEffect(CommandFailure)(failure), refusalText);
};

describe('refusalText', () => {
  it.effect('says how to go on after a refused command', () => {
    return Effect.gen(function* () {
      const text = yield* wordsFor(StageCommandRefused.make({}));

      assert.include(text, 'Try again');
    });
  });

  it.effect('says how to get a missing Stage back', () => {
    return Effect.gen(function* () {
      const text = yield* wordsFor(StageNotInstalled.make({}));

      assert.include(text, 'open it again');
    });
  });
});
