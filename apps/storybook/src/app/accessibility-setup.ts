import { Array, Effect, MutableRef, Option, Predicate, Struct } from 'effect';
import type { StoryContext } from 'storybook/internal/types';
import { afterEach, beforeEach, expect, type TestContext } from 'vitest';
import { commands, server } from 'vitest/browser';

import { listen, type Listener } from '#src/shared/lib/announcements.ts';
import { axeFaults } from '#src/shared/lib/axe-faults.ts';
import { axeInModes } from '#src/shared/lib/story-axe.ts';
import { emulateInBrowser } from '#src/shared/lib/test-browser.ts';
import { walkedFocus } from '#src/shared/lib/walked-focus.ts';
import { focusFaults, hiddenStops } from '#src/shared/model/focus-walk.ts';
import { featuresOf, type MediaFeatures, SYSTEM_FEATURES } from '#src/shared/model/media-features.ts';
import { type Spoken, spokenTwice } from '#src/shared/model/spoken-twice.ts';
import { ownStoryId, type StoryNote, type TestedStory } from '#src/shared/model/tested-story.ts';

/**
 * What ran after a story, as the shell reads it.
 */
interface StoryRun {
  readonly heard: readonly Spoken[];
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
 * Whether there is a story to look into: one that was handed over and has passed.
 */
const isShown = (story: TestedStory | undefined, task: TestContext['task']): story is TestedStory => {
  // Storybook hands the story over before it notes the id. An id alone means that a new version hands it over
  // elsewhere, and then no story would be looked into.
  if (Predicate.hasProperty(task.meta, 'storyId')) {
    expect(story, 'the story Storybook hands to its test').toBeDefined();
  }

  return Predicate.isNotUndefined(story) && task.result?.state !== 'fail';
};

/**
 * The file that keeps what a screen reader is given of a story.
 */
const keptFile = (id: StoryContext['id']) => {
  return `${server.config.root}/tests/accessibility/${id}.txt`;
};

/**
 * Compares what a screen reader is given of a story, and what it read out by itself, with what is kept.
 */
const expectKept = async (id: StoryContext['id'], tree: string, heard: readonly Spoken[]) => {
  const said = Array.map(heard, ({ words }) => {
    return `# read out by itself: ${words}\n`;
  });

  await expect(`${tree}\n${Array.join(said, '')}`).toMatchFileSnapshot(keptFile(id));
};

/**
 * Whether anything is kept of a story yet.
 */
const isKept = async (id: StoryContext['id']) => {
  try {
    await commands.readFile(keptFile(id));

    return true;
  } catch {
    return false;
  }
};

/**
 * Whether a story is compared with what is kept: one with nothing wrong always, which keeps it for the first time, and
 * one with something wrong where it is kept already.
 */
const isCompared = async (id: StoryContext['id'], faults: readonly string[]) => {
  if (Array.isReadonlyArrayNonEmpty(faults)) {
    return await isKept(id);
  }

  return true;
};

/**
 * Looks into the accessibility of each story once it has passed, and compares what a screen reader is given of it with
 * what is kept. One run tells both, what is wrong and what has changed; of a story with something wrong nothing is
 * kept for the first time, since that would keep what its repair changes.
 */
afterEach(async ({ signal, story, task }) => {
  const heard = Option.match(MutableRef.get(listener), {
    onNone: Array.empty<Spoken>,
    onSome: ({ stop }) => {
      return stop();
    },
  });

  if (!isShown(story, task)) {
    return;
  }

  // Before the focus is taken through the story, which leaves it as it was but for that.
  const tree = await commands.accessibilityTree();

  const look = faultsOf({
    heard,
    note: task.meta,
    story,
  });

  // A look that takes too long ends with its story, and does not go on pressing keys in the next one.
  const faults = await Effect.runPromise(look, {
    signal,
  });

  // Soft, so that the same run goes on to what is kept and tells both: a second run of every story for a changed text
  // costs minutes.
  expect.soft(faults, `the accessibility of the story:\n${Array.join(faults, '\n')}\n`).toHaveLength(0);

  const own = ownStoryId(task.meta);

  if (Option.isSome(own) && (await isCompared(own.value, faults))) {
    await expectKept(own.value, tree, heard);
  }
});
