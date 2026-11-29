import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Path, pipe, String } from 'effect';

import { renderHelperNames } from '#src/shared/lib/effect-helper-names-render.ts';
import { installedHelpers } from '#src/shared/lib/effect-installed-helpers.ts';

/**
 * How long the test waits for the syntax trees of every module of Effect, which takes seconds on a loaded machine.
 */
const PARSE_TIMEOUT = Duration.minutes(2);

/**
 * A source with its white space collapsed, since the committed tables are formatted after they are generated.
 */
const collapsed = (source: string): string => {
  return pipe(source, String.split(/\s+/u), Array.join(' '));
};

layer(NodeServices.layer)('the Effect helper tables', (it) => {
  it.effect(
    'match the installed Effect sources; run `npm run generate:effect-helpers` when they do not',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const committed = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', '..', 'src', 'shared', 'lib', 'effect-helper-names.ts'));
        const helpers = yield* installedHelpers;

        assert.strictEqual(collapsed(committed), collapsed(renderHelperNames(helpers)), 'effect-helper-names.ts is stale: run `npm run generate:effect-helpers` in packages/oxlint-config and commit the result');
      });
    },
    Duration.toMillis(PARSE_TIMEOUT),
  );
});
