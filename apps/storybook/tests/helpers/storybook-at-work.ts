import { NodeServices } from '@effect/platform-node';
import { streamProcessLines, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Context, Effect, Function, Layer, Option, Path, pipe, Result, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The address a Storybook at work says it is at, once it is up.
 */
const ADDRESS = /Local:\s+(http:\/\/\S+\/)/u;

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
 * Starts it, and is there once it says where it is. It ends with the layer.
 */
export const storybookAtWorkLayer = Layer.effect(
  StorybookAtWork,
  Effect.gen(function* () {
    const path = yield* Path.Path;

    const lines = streamProcessLines(
      ChildProcess.make('storybook', ['dev', '--ci', '--no-version-updates'], {
        cwd: path.resolve(import.meta.dirname, '..', 'fixtures', 'host'),
        env: {
          STORYBOOK_DISABLE_TELEMETRY: '1',
        },
        extendEnv: true,
        forceKillAfter: WRITE_GRACE,
        stdin: 'ignore',
      }),
      Function.constant(Effect.void),
    );

    const nextAddresses = yield* Stream.toPull(
      Stream.filterMap(lines, (line) => {
        return pipe(line, String.match(ADDRESS), Option.flatMap(Array.get(1)), Result.fromOption(Function.constVoid));
      }),
    );

    const [address] = yield* nextAddresses;

    return StorybookAtWork.of({
      address,
    });
  }),
).pipe(Layer.provide(NodeServices.layer));
