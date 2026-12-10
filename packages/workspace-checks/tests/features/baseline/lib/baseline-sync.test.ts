import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, Struct } from 'effect';

import { syncBaseline } from '#src/features/baseline/lib/baseline-sync.ts';
import type { RunOptions } from '#src/features/check/lib/check-run.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';
import { FORBIDDEN_FILE } from '#tests/helpers/stand-in-check.ts';

/**
 * A repository that tracks two secrets and a key, configured to forbid them, with a baseline that records a key that is
 * gone and an entry no longer configured.
 */
const RECORDED_REPOSITORY = {
  '.env': 'TOKEN=1\n',
  '.npmrc': 'token=1\n',
  id_rsa: 'key\n',
  'package.json': {
    name: 'root',
    workspaces: ['packages/*'],
  },
  'workspace-checks.baseline.json': {
    keys: ['old_key'],
    retired: ['notes.txt'],
  },
  'workspace-checks.config.json': {
    checks: [
      {
        id: 'secrets',
        options: {
          files: ['.npmrc', '.env'],
        },
        use: 'forbidden-file',
      },
      {
        id: 'keys',
        options: {
          files: ['id_rsa'],
        },
        use: 'forbidden-file',
      },
    ],
  },
};

/**
 * Syncs the baseline of a fresh copy of the recorded repository, as the command line does, and returns what it
 * reported with the baseline's text before and after.
 */
const syncedIn = Effect.fnUntraced(function* (times: number, options: Omit<RunOptions, 'root'> = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* temporaryRepository(RECORDED_REPOSITORY);
  const config = yield* loadConfig([FORBIDDEN_FILE], path.join(root, 'workspace-checks.config.json'));

  const syncs = yield* Effect.forEach(
    Array.from({
      length: times,
    }),
    () => {
      return Effect.zipWith(
        syncBaseline(
          config,
          Struct.assign(options, {
            root,
          }),
        ),
        fileSystem.readFileString(path.join(root, 'workspace-checks.baseline.json')),
        (change, text) => {
          return {
            change,
            text,
          };
        },
      );
    },
    {
      concurrency: 1,
    },
  );

  return syncs;
});

layer(NodeServices.layer)('syncBaseline', (it) => {
  it.effect('writes the Violations sorted by entry id and subject, and reports how many entries it added and removed', () => {
    return Effect.gen(function* () {
      const [first, second] = yield* syncedIn(2);

      assert.strictEqual(first?.text, '{\n  "keys": [\n    "id_rsa"\n  ],\n  "secrets": [\n    ".env",\n    ".npmrc"\n  ]\n}\n');

      assert.deepInclude(first?.change, {
        added: 3,
        removed: 2,
      });

      assert.strictEqual(second?.text, first?.text);

      assert.deepInclude(second?.change, {
        added: 0,
        removed: 0,
      });
    });
  });

  it.effect('rewrites only the entries of the given Checks', () => {
    return Effect.gen(function* () {
      const [only] = yield* syncedIn(1, {
        checks: ['secrets'],
      });

      assert.strictEqual(only?.text, '{\n  "keys": [\n    "old_key"\n  ],\n  "retired": [\n    "notes.txt"\n  ],\n  "secrets": [\n    ".env",\n    ".npmrc"\n  ]\n}\n');

      assert.deepInclude(only?.change, {
        added: 2,
        removed: 0,
      });
    });
  });
});
