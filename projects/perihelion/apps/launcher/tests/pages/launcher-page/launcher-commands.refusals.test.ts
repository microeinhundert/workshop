import { assert, describe, it } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { LauncherNotMoved, LauncherNotReplaced, LauncherPlaceTaken } from '#src/features/launcher-update/model/launcher-update-failures.ts';
import { StageCommandRefused } from '#src/features/playback/model/playback-failures.ts';
import { ChoiceNotKept } from '#src/features/reports/model/reports-failures.ts';
import { refusalWords } from '#src/pages/launcher-page/launcher-commands.ts';
import { CommandFailure, StageNotInstalled } from '#src/pages/launcher-page/launcher-failures.ts';

/**
 * The page's words for a failure, once it has crossed from the Launcher to the page.
 */
const wordsFor = (failure: (typeof CommandFailure)['Type']) => {
  return Effect.map(Schema.encodeEffect(CommandFailure)(failure), refusalWords);
};

describe('refusalWords', () => {
  it.effect.each([
    {
      failure: Function.constant(StageCommandRefused.make({})),
      name: 'a refused command',
      way: 'or close the Stage and start it again.',
    },
    {
      failure: Function.constant(StageNotInstalled.make({})),
      name: 'a Stage that is gone',
      way: 'Close the Launcher and open it again to download it.',
    },
    {
      failure: () => {
        return ChoiceNotKept.make({
          cause: new Error('no room'),
        });
      },
      name: 'an answer that could not be kept',
      way: 'or look whether this computer has room left.',
    },
    {
      failure: Function.constant(LauncherNotReplaced.make({})),
      name: 'a restart without a newer Launcher in its place',
      way: 'It tries again the next time you start the Launcher.',
    },
    {
      failure: Function.constant(LauncherNotMoved.make({})),
      name: 'a move that failed',
      way: 'Drag it to Applications yourself, and open it there.',
    },
    {
      failure: Function.constant(LauncherPlaceTaken.make({})),
      name: 'a move to where another one lies',
      way: 'Quit this one and open that, or delete that and try again.',
    },
  ])('say what happened, and then how to go on after $name', ({ failure, way }) => {
    return Effect.gen(function* () {
      const words = yield* wordsFor(failure());

      assert.lengthOf(words, 2);
      assert.strictEqual(words[1], way);
    });
  });
});
