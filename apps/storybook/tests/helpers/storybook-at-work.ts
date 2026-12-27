import { Context, Effect, Layer, Path } from 'effect';

import { startStorybook } from '#src/shared/api/storybook-server.ts';

/**
 * Where a Storybook at work is.
 */
interface RunningStorybook {
  readonly address: string;
}

/**
 * The Storybook of the fixtures, started as a person at work starts one.
 */
export class StorybookAtWork extends Context.Service<StorybookAtWork, RunningStorybook>()('@microeinhundert/storybook/tests/helpers/storybook-at-work/StorybookAtWork') {}

/**
 * Starts it, and is there once it is up. It ends with the layer. The caller provides the processes, and with them what
 * the Storybook reaches.
 */
export const storybookAtWorkLayer = Layer.effect(
  StorybookAtWork,
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const { port } = yield* startStorybook(path.resolve(import.meta.dirname, '..', 'fixtures', 'host'));

    return StorybookAtWork.of({
      address: `http://127.0.0.1:${port}/`,
    });
  }),
);
