import { assert, describe, it } from '@effect/vitest';
import { exitedWith, standInSpawner } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Stream } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { startStorybook } from '#src/shared/api/storybook-server.ts';

/**
 * What a Storybook prints that does not come up.
 */
const PRINTED = Stream.encodeText(Stream.make('Starting\nNo stories were found\n'));

/**
 * How the process ends. Only the end of what it prints is looked at.
 */
const EXIT = exitedWith(ChildProcessSpawner.ExitCode(1));

/**
 * The message of the failure of a start in an environment where Storybook is the given process.
 */
const failureOf = Effect.fn('failureOf')(function* (spawner: ChildProcessSpawner.ChildProcessSpawner['Service']) {
  const { message } = yield* startStorybook('/repository').pipe(Effect.scoped, Effect.flip, Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));

  return message;
});

describe('startStorybook', () => {
  it.effect('says what a Storybook printed last that ended before it was up', () => {
    return Effect.gen(function* () {
      const message = yield* failureOf(standInSpawner(EXIT, PRINTED));

      assert.strictEqual(message, 'Storybook ended by itself. The last it printed:\nStarting\nNo stories were found');
    });
  });

  it.effect('waits no longer than 45 seconds for one that never says where it is', () => {
    return Effect.gen(function* () {
      const started = yield* Effect.forkChild(failureOf(standInSpawner(EXIT, Stream.concat(PRINTED, Stream.never))));

      yield* TestClock.adjust(Duration.seconds(45));
      const message = yield* Fiber.join(started);

      assert.strictEqual(message, 'Storybook did not say within 45s where it is. The last it printed:\nStarting\nNo stories were found');
    });
  });
});
