import { Array, Effect, MutableRef, Option, Predicate, Struct } from 'effect';
import { afterEach, beforeEach, expect } from 'vitest';
import { commands, server } from 'vitest/browser';

import { listen, type Listener } from '#src/shared/lib/announcements.ts';
import { axeFaults } from '#src/shared/lib/axe-faults.ts';
import { axeInModes } from '#src/shared/lib/story-axe.ts';
import { emulateInBrowser } from '#src/shared/lib/test-browser.ts';
import { walkedFocus } from '#src/shared/lib/walked-focus.ts';
import { focusFaults, hiddenStops } from '#src/shared/model/focus-walk.ts';
import { featuresOf, type MediaFeatures, SYSTEM_FEATURES } from '#src/shared/model/media-features.ts';
import { spokenTwice } from '#src/shared/model/spoken-twice.ts';
import { ownStoryId, type StoryNote, type TestedStory } from '#src/shared/model/tested-story.ts';

/**
 * What ran after a story, as the shell reads it.
 */
interface StoryRun {
  readonly heard: readonly string[];
  readonly note: StoryNote;
  readonly story: TestedStory;
}

/**
 * A system whose reader has set the colours.
 */
const READERS_PALETTE: Pick<MediaFeatures, 'forcedColors'> = {
  forcedColors: 'active',
};

/**
 * What of the focus does not show in the reader's own palette, in which a browser leaves out every shadow and draws
 * every ground itself.
 */
const walkedInPalette = Effect.fn('walkedInPalette')(function* ({ globals }: TestedStory) {
  const own = Option.getOrElse(featuresOf(globals), () => {
    return SYSTEM_FEATURES;
  });

  yield* emulateInBrowser(Struct.assign(own, READERS_PALETTE));

  const walk = yield* walkedFocus;

  yield* emulateInBrowser(own);

  return hiddenStops(walk);
});

/**
 * Everything that is wrong with the accessibility of a story that has passed. A `.test()` of a story starts from the
 * same view, so only the story itself is looked at in every mode and walked through with the keyboard.
 */
const faultsOf = Effect.fn('faultsOf')(function* ({ heard, note, story }: StoryRun) {
  const isOwn = Option.isSome(ownStoryId(note));
  const findings = yield* axeInModes(story, note.reports ?? [], isOwn);
  const { idle, open, violated } = yield* axeFaults(findings, story.parameters);
  const always = [...violated, ...open, ...spokenTwice(heard)];

  if (!isOwn) {
    return always;
  }

  const walk = yield* walkedFocus;
  const palette = yield* walkedInPalette(story);

  return [
    ...always,
    ...idle,
    ...focusFaults(walk),
    ...Array.map(palette, (fault) => {
      return `in forced colours, ${fault}`;
    }),
  ];
});

/**
 * What listens to the page of the story that runs now.
 */
const listener = MutableRef.make(Option.none<Listener>());

beforeEach(() => {
  MutableRef.set(listener, Option.some(listen()));
});

/**
 * Looks into the accessibility of each story once it has passed, and compares what a screen reader is given of it with
 * what is kept.
 */
afterEach(async ({ story, task }) => {
  const heard = Option.match(MutableRef.get(listener), {
    onNone: Array.empty<string>,
    onSome: ({ stop }) => {
      return stop();
    },
  });

  if (Predicate.isUndefined(story) || task.result?.state === 'fail') {
    return;
  }

  // Before the focus is taken through the story, which leaves it as it was but for that.
  const tree = await commands.accessibilityTree();

  const faults = await Effect.runPromise(
    faultsOf({
      heard,
      note: task.meta,
      story,
    }),
  );

  expect(faults, `the accessibility of the story:\n${Array.join(faults, '\n')}\n`).toHaveLength(0);

  const own = ownStoryId(task.meta);

  if (Option.isSome(own)) {
    const said = Array.map(heard, (words) => {
      return `# read out by itself: ${words}\n`;
    });

    await expect(`${tree}\n${Array.join(said, '')}`).toMatchFileSnapshot(`${server.config.root}/tests/accessibility/${own.value}.txt`);
  }
});
