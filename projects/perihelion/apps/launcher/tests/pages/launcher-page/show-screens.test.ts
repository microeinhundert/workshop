import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option } from 'effect';

import type { VoiceState } from '#src/features/announcement/model/voice-state.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { figureOf } from '#src/pages/launcher-page/screen-figure.ts';
import { type LauncherScreen, titleOf } from '#src/pages/launcher-page/screen-parts.ts';
import { UNTOUCHED_SHOW } from '#src/pages/launcher-page/show-screens.ts';
import { commandsOf, PLAYED, screenOfRun, wordsOf } from '#tests/helpers/seen-screens.ts';

/**
 * A Stage whose warning is answered.
 */
const running = (isPlaying: boolean, seconds: number, openingSecondsLeft = Option.none<number>()): StageRun => {
  return StageRun.cases.Running.make({
    isFlashWarningGiven: true,
    isPlaying,
    openingSecondsLeft,
    seconds,
  });
};

/**
 * A Stage that waits at the beginning of its Show.
 */
const WAITING = running(false, 0);

/**
 * A Stage whose Opening is in its middle.
 */
const openingHalf = (isPlaying: boolean): StageRun => {
  return running(isPlaying, 0, Option.some(13.125));
};

/**
 * What a page asks for. A poster asks for nothing.
 */
const questionOn = (screen: LauncherScreen) => {
  if (screen.kind !== 'page') {
    return Option.none();
  }

  return screen.question;
};

/**
 * What stands beside the title of a poster.
 */
const figureOn = (screen: LauncherScreen): string => {
  if (screen.kind !== 'poster') {
    return assert.fail(`"${titleOf(screen)}" is a page`);
  }

  return Option.match(figureOf(screen.progress), {
    onNone: Function.constant(''),
    onSome: ({ text }) => {
      return text;
    },
  });
};

describe('runningScreen', () => {
  it('asks who is on stage while the Show waits at its beginning', () => {
    const screen = screenOfRun(WAITING);

    assert.strictEqual(screen.key, 'beginning');
    assert.deepStrictEqual(commandsOf(screen), ['begin', 'stop']);
    assert.deepStrictEqual(
      questionOn(screen),
      Option.some({
        artist: {
          fault: Option.none(),
          help: 'Leave it empty for an Opening without a name.',
          isDisabled: false,
          value: '',
        },
        isOpeningPlayed: true,
        sayAs: {
          fault: Option.none(),
          help: 'Fill in the artist first.',
          isDisabled: true,
          value: '',
        },
      }),
    );
  });

  it('says what is wrong with a name only while the Opening plays', () => {
    const page = {
      show: {
        ...UNTOUCHED_SHOW,
        fields: {
          artist: '\u200B',
          sayAs: '',
        },
        isChecked: true,
      },
    };

    const faults = Array.map([true, false], (isOpeningPlayed) => {
      const question = questionOn(
        screenOfRun(
          WAITING,
          {
            ...PLAYED,
            isOpeningPlayed,
          },
          page,
        ),
      );

      return Option.exists(question, ({ artist }) => {
        return Option.isSome(artist.fault);
      });
    });

    assert.deepStrictEqual(faults, [true, false]);
  });

  it('says that the Opening is off, and nothing of how long it takes', () => {
    const screen = screenOfRun(WAITING, {
      ...PLAYED,
      isOpeningPlayed: false,
    });

    assert.include(wordsOf(screen), 'The Opening is off.');
    assert.nestedPropertyVal(screen, 'note._tag', 'None');
  });

  it('fills the name as far as the Opening is, counts down beside it, and offers to skip it', () => {
    const screen = screenOfRun(openingHalf(true));

    assert.strictEqual(titleOf(screen), 'Opening playing');
    assert.deepStrictEqual(commandsOf(screen), ['pause', 'skip', 'stop']);
    assert.deepStrictEqual(screen.light, {
      kind: 'fill',
      part: 0.5,
    });
    assert.strictEqual(figureOn(screen), '0:13');
  });

  it('offers to go on with a paused Opening or to start over, and not to skip it', () => {
    const screen = screenOfRun(openingHalf(false));

    assert.strictEqual(titleOf(screen), 'Opening paused');
    assert.deepStrictEqual(commandsOf(screen), ['play', 'rewind', 'stop']);
    assert.strictEqual(screen.light.kind, 'fill-low');
  });

  it.each<{
    readonly voice: VoiceState;
    readonly words: string;
  }>([
    {
      voice: 'preparing',
      words: 'Its voice is still getting ready.',
    },
    {
      voice: 'ready',
      words: 'Watch it in the Stage’s window.',
    },
    {
      voice: 'silent',
      words: 'It plays without its voice this time.',
    },
    {
      voice: 'tooLong',
      words: 'The name is too long to say, so the voice welcomes without it.',
    },
    {
      voice: 'unsayable',
      words: 'The voice cannot say this name, so it welcomes without it.',
    },
  ])('says of a voice that is $voice what there is to say', ({ voice, words }) => {
    const screen = screenOfRun(openingHalf(true), {
      ...PLAYED,
      voice,
    });

    assert.include(wordsOf(screen), words);
  });

  it('shows the Show once the page has counted to its beginning, before the Stage says so', () => {
    const screen = screenOfRun(openingHalf(true), PLAYED, {
      show: {
        ...UNTOUCHED_SHOW,
        place: Option.some(0.1),
      },
    });

    assert.strictEqual(titleOf(screen), 'The Show is playing');
    assert.strictEqual(figureOn(screen), '0:00');
    assert.strictEqual(screen.key, screenOfRun(openingHalf(true)).key, 'the screen came anew as the Show began');
  });

  it('takes a Show that is paused as it plays for no beginning', () => {
    assert.strictEqual(titleOf(screenOfRun(running(false, 0.1))), 'The Show is paused');
  });
});
