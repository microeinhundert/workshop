import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Duration, Effect, Path } from 'effect';

import { runExample } from '#tests/helpers/example-command.ts';
import { exampleText, installKit } from '#tests/helpers/example-repository.ts';
import { runShell } from '#tests/helpers/example-shell.ts';
import { assertShows } from '#tests/helpers/shown-example.ts';

/**
 * The walk starts git, npm and release-kit some twenty times, about eight seconds alone.
 */
const WALK_TIMEOUT = Duration.toMillis(Duration.seconds(80));

/**
 * The check each step of the guide ends with.
 */
const CHECK = ['check', '--base', 'main'];

layer(NodeServices.layer)('The getting-started guide, followed from an empty folder', (it) => {
  it.effect(
    'ends in a passing check, by way of a change without a changeset',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const folder = yield* temporaryDirectory({});
        const root = path.join(folder, 'acme');

        /**
         * Runs the commands of a file the guide shows.
         */
        const type = Effect.fnUntraced(function* (cwd: string, file: string) {
          const commands = yield* exampleText(`getting-started/${file}`);

          yield* runShell(cwd, commands);
        });

        yield* type(folder, 'repository.sh');
        yield* installKit(root);

        yield* writeFiles(root, {
          '.changeset/config.json': yield* exampleText('getting-started/config.json'),
          'release.config.ts': yield* exampleText('getting-started/release.config.ts'),
        });

        const written = yield* runExample(root, ['workflow']);

        yield* assertShows(written.printed, 'getting-started/workflow.txt');
        yield* type(root, 'commit.sh');

        const first = yield* runExample(root, CHECK);

        yield* assertShows(first.printed, 'getting-started/passed.txt');
        assert.strictEqual(first.exitCode, 0);

        yield* type(root, 'change.sh');

        const forgotten = yield* runExample(root, CHECK);

        yield* assertShows(forgotten.printed, 'getting-started/missing-changeset.txt');
        assert.strictEqual(forgotten.exitCode, 1);

        yield* type(root, 'changeset.sh');

        const shown = yield* runShell(root, 'cat .changeset/*.md');

        yield* assertShows(shown, 'getting-started/changeset.md.txt');

        const covered = yield* runExample(root, CHECK);

        yield* assertShows(covered.printed, 'getting-started/passed.txt');
        assert.strictEqual(covered.exitCode, 0);
      });
    },
    WALK_TIMEOUT,
  );
});
