import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Cause, Duration, Effect, Fiber, FileSystem, Path, pipe, Schedule, String } from 'effect';
import { TestClock } from 'effect/testing';

import { hookPayloadOf } from '#src/features/testing/lib/hook-payloads.ts';
import { copiedBundle, runBundleCopyIn } from '#tests/helpers/bundled-bin.ts';
import { editIn } from '#tests/helpers/protected-project.ts';
import { buildInStaging } from '#tooling/pack/staged-build.ts';

/**
 * The file the configuration writes once the bin has loaded it, which is the moment the hook has started on the bundle.
 */
const LOADING = 'loading';

/**
 * The file the configuration waits for before it ends loading, and the hook goes on to the Policy.
 */
const RELEASE = 'release';

/**
 * A configuration module that holds the hook between its start and its first Policy: it signals that it is loading and
 * waits until it is released. It imports nothing of the kit, so the hook runs on the bundle it started with alone. Its
 * one Policy, `self-protection`, loads its rule from a chunk of its own the first time a Bash call reaches it, which
 * here is after the bundle was swapped.
 */
const HOLDING_CONFIG = unindent`
  import { existsSync, writeFileSync } from 'node:fs';
  import { setTimeout } from 'node:timers/promises';

  writeFileSync(new URL('./${LOADING}', import.meta.url), '');

  while (!existsSync(new URL('./${RELEASE}', import.meta.url))) {
    await setTimeout(10);
  }

  export default {
    policies: [{ id: 'self-protection', use: 'self-protection' }],
  };
`;

/**
 * How long the test waits for the hook to load its configuration.
 */
const LOAD_WAIT = Duration.seconds(20);

/**
 * The name of a chunk, its hash changed as a rebuild of changed sources changes it; an entry, whose name has no hash,
 * keeps its name.
 */
const rebuiltName = (file: string) => {
  return pipe(file, String.replace(/-([\w-]{8})\.mjs$/u, '-$1next.mjs'));
};

/**
 * A rebuild of the bundle as `npm run build` writes it into its staging folder: every file of the bundle, each chunk
 * under a name of a new hash.
 */
const rebuild = Effect.fn('rebuild')(function* (dist: string, staging: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fileSystem.readDirectory(dist);

  yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.copy(path.join(dist, file), path.join(staging, rebuiltName(file)));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Waits until the hook has loaded its configuration, looking every 20 milliseconds.
 */
const loaded = Effect.fn('loaded')(function* (project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.exists(path.join(project, LOADING)).pipe(
    Effect.filterOrFail(
      (exists) => {
        return exists;
      },
      () => {
        return new Cause.NoSuchElementError(`The hook did not load its configuration within ${Duration.format(LOAD_WAIT)}.`);
      },
    ),
    // Only the wait itself is retried: a failure of the file system shows as itself.
    Effect.retry({
      schedule: Schedule.spaced(Duration.millis(20)).pipe(
        Schedule.upTo({
          duration: LOAD_WAIT,
        }),
      ),
      while: Cause.isNoSuchElementError,
    }),
  );
});

layer(NodeServices.layer)('A bundle swapped while a hook runs', (it) => {
  it.effect('leaves the hook the chunks of the bundle it started on, which it loads after the swap (#1357)', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const kit = yield* temporaryDirectory();
      const bin = yield* copiedBundle(kit);
      const dist = path.dirname(bin);

      const project = yield* temporaryDirectory({
        'harness.config.ts': HOLDING_CONFIG,
      });

      const hook = yield* Effect.forkChild(
        runBundleCopyIn(
          {
            bin,
            env: {},
            project,
          },
          ['hook', 'PreToolUse'],
          hookPayloadOf(editIn(project, 'Write', path.join(project, 'harness.config.ts'))),
        ),
      );

      // Live clock: the hook is a real process, which loads its configuration in real time, never on the test clock.
      yield* TestClock.withLive(loaded(project));
      yield* buildInStaging(dist, (staging) => {
        return rebuild(dist, staging);
      });

      const swapped = yield* fileSystem.readDirectory(dist);
      const swappedRules = Array.filter(swapped, String.startsWith('self-protection-rule-'));

      yield* fileSystem.writeFileString(path.join(project, RELEASE), '');

      const run = yield* Fiber.join(hook);

      // The bundle in place holds the rule only under its new name, so the hook can have loaded it only from its own.
      assert.deepStrictEqual(Array.map(swappedRules, String.endsWith('next.mjs')), [true]);
      assert.notInclude(run.stderr, 'ENOENT');
      assert.include(run.stderr, 'harness.config.ts, a file of the harness configuration, which harness-kit protects from the agent');
      assert.strictEqual(run.exitCode, 2);
    });
  });
});
