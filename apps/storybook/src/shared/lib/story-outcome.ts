import { MutableRef, Option, pipe } from 'effect';
import type { TestContext } from 'vitest';

/**
 * The test of a story, as far as its outcome is read here.
 */
type StoryTask = Pick<TestContext['task'], 'result'>;

/**
 * The test asked about last, and whether it had passed as it was first asked about.
 */
const lastAsked = MutableRef.make(
  Option.none<{
    readonly hasPassed: boolean;
    readonly task: StoryTask;
  }>(),
);

/**
 * Whether a story has passed by itself, however often this is asked: the first check that asks does so
 * before it has looked into the story, so what a check finds keeps no later one from telling its own.
 */
export const hasPassed = (task: StoryTask): boolean => {
  const asked = pipe(
    MutableRef.get(lastAsked),
    Option.filter((last) => {
      return last.task === task;
    }),
    Option.getOrElse(() => {
      return {
        hasPassed: task.result?.state !== 'fail',
        task,
      };
    }),
  );

  MutableRef.set(lastAsked, Option.some(asked));

  return asked.hasPassed;
};
