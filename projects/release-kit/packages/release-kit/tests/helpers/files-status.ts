import { assert } from '@effect/vitest';
import { commandRuns, printedText } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, pipe, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import type { FakeWorld } from '#tests/helpers/fake-world.ts';
import { onMaintainersMachine } from '#tests/helpers/release-scenario.ts';
import { type PortOverrides, withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = commandRuns(releaseKitCommand);

/**
 * What `status` prints of the files of `@acme/widgets`: the lines below its heading, up to the next one.
 */
export const filesStatus = Effect.fnUntraced(function* (world: FakeWorld, configFile: string, overrides: PortOverrides = {}) {
  const exit = yield* releaseKit(['status', '--config', configFile]).pipe(withWorldPlatforms(world, overrides), onMaintainersMachine(world));
  const lines = yield* TestConsole.logLines;

  assert.isTrue(Exit.isSuccess(exit));

  return pipe(
    printedText(lines),
    String.split('\n'),
    Array.dropWhile((line) => {
      return line !== '### Files of `@acme/widgets`';
    }),
    Array.drop(1),
    Array.takeWhile((line) => {
      return !String.startsWith(line, '### ');
    }),
    Array.filter(String.isNonEmpty),
  );
});
