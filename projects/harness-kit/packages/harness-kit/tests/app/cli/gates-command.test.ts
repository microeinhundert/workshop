import { assert, layer } from '@effect/vitest';
import { type FileTree, printedBy, printedText, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Inspectable, type Schema } from 'effect';

import { inProject } from '#tests/helpers/config-files.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { refusalsOf } from '#tests/helpers/refused-command-lines.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A catalog with stackless kinds, some with default gates, and projects that use them, set their own gates or are
 * deprecated.
 */
const CATALOG: Schema.Json = {
  groups: {
    platform: {},
  },
  kinds: {
    app: {
      gates: ['bin/rspec', 'bin/rubocop', 'bin/packwerk check'],
      stackless: true,
    },
    engine: {
      gates: [
        {
          exclusive: true,
          name: 'rspec',
          run: 'bin/rspec',
          timeout: 1800,
        },
      ],
      stackless: true,
    },
    infra: {
      stackless: true,
    },
  },
  projects: [
    {
      group: 'platform',
      kind: 'app',
      name: 'api',
    },
    {
      group: 'platform',
      kind: 'engine',
      name: 'billing',
    },
    {
      gates: ['bin/rails test'],
      group: 'platform',
      kind: 'app',
      name: 'legacy',
    },
    {
      group: 'platform',
      kind: 'infra',
      name: 'gitops',
    },
    {
      deprecated: true,
      group: 'platform',
      kind: 'app',
      name: 'scripts',
    },
  ],
};

/**
 * The derived gate of a working copy whose `package.json` has a `check:translations` script.
 */
const TRANSLATIONS = {
  gate: 'pnpm run check:translations',
  when: {
    file: 'package.json',
    path: ['scripts', 'check:translations'],
  },
};

/**
 * A repository named as the given project of {@link CATALOG}, with a configuration that derives the given gates, and
 * the given files.
 */
const repository = (project: string, derived: readonly Schema.Json[], files: FileTree) => {
  return temporaryDirectory({
    ...files,
    '.git/HEAD': 'ref: refs/heads/main\n',
    'harness.config.json': {
      gates: {
        derived: [...derived],
      },
      policies: [],
      projects: {
        identity: {
          explicit: project,
        },
        source: {
          catalog: CATALOG,
        },
      },
    },
  });
};

/**
 * What `gates resolve` with the given arguments printed in the repository and its exit code: 0, or the one it failed
 * with.
 */
const resolveIn = Effect.fn('resolveIn')(function* (root: string, args: readonly string[]) {
  const { errorLines, logLines, value } = yield* printedBy(
    runHarnessKit(['gates', 'resolve', ...args], Effect.succeed('')).pipe(
      inProject(root),
      Effect.as(0),
      Effect.catchTag('CommandExited', (failure) => {
        return Effect.succeed(failure.exitCode);
      }),
    ),
  );

  return {
    code: value,
    errors: printedText(errorLines),
    lines: Array.map(logLines, (line) => {
      return Inspectable.toStringUnknown(line);
    }),
  };
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Gates command', (it) => {
  it.effect('an app gets the app defaults', () => {
    return Effect.gen(function* () {
      const root = yield* repository('api', [], {});
      const resolved = yield* resolveIn(root, []);

      assert.strictEqual(resolved.code, 0);
      assert.deepStrictEqual(resolved.lines, ['bin/rspec', 'bin/rubocop', 'bin/packwerk check']);
    });
  });

  it.effect('a project of another kind gets that kind’s defaults, with their name, lock and time limit', () => {
    return Effect.gen(function* () {
      const root = yield* repository('billing', [], {});
      const resolved = yield* resolveIn(root, ['--json']);

      assert.strictEqual(resolved.code, 0);
      assert.deepStrictEqual(resolved.lines, ['[{"exclusive":true,"name":"rspec","run":"bin/rspec","timeout":1800}]']);
    });
  });

  it.effect('a repo with its own gates gets only those', () => {
    return Effect.gen(function* () {
      const root = yield* repository('legacy', [], {});
      const resolved = yield* resolveIn(root, []);

      assert.deepStrictEqual(resolved.lines, ['bin/rails test']);
    });
  });

  it.effect('a kind without defaults fails loud and names the kind', () => {
    return Effect.gen(function* () {
      const root = yield* repository('gitops', [], {});
      const resolved = yield* resolveIn(root, []);

      assert.strictEqual(resolved.code, 1);
      assert.include(resolved.errors, 'The project gitops (kind infra) has no gates');
    });
  });

  it.effect('a repository the catalog does not list is named and exits 1', () => {
    return Effect.gen(function* () {
      const root = yield* repository('unknown-repo', [], {});
      const resolved = yield* resolveIn(root, []);

      assert.strictEqual(resolved.code, 1);
      assert.include(resolved.errors, 'unknown-repo');
    });
  });

  it.effect('a deprecated repository fails loud and has no gates', () => {
    return Effect.gen(function* () {
      const root = yield* repository('scripts', [], {});
      const resolved = yield* resolveIn(root, []);

      assert.strictEqual(resolved.code, 1);
      assert.include(resolved.errors, 'The project scripts is deprecated');
      assert.deepStrictEqual(resolved.lines, []);
    });
  });

  it.effect('a package.json with the script adds the gate last', () => {
    return Effect.gen(function* () {
      const root = yield* repository('api', [TRANSLATIONS], {
        'package.json': {
          scripts: {
            'check:translations': 'node check.js',
          },
        },
      });

      const resolved = yield* resolveIn(root, []);

      assert.deepStrictEqual(resolved.lines, ['bin/rspec', 'bin/rubocop', 'bin/packwerk check', 'pnpm run check:translations']);
    });
  });

  it.effect('a derived gate is not added without the script, without the file or when the file is not JSON', () => {
    return Effect.gen(function* () {
      const withoutScript = yield* repository('legacy', [TRANSLATIONS], {
        'package.json': {
          scripts: {},
        },
      });

      const withoutFile = yield* repository('legacy', [TRANSLATIONS], {});

      const notJson = yield* repository('legacy', [TRANSLATIONS], {
        'package.json': '{ not json',
      });

      const resolved = yield* Effect.forEach(
        [withoutScript, withoutFile, notJson],
        (root) => {
          return resolveIn(root, []);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(resolved, (each) => {
          return each.lines;
        }),
        [['bin/rails test'], ['bin/rails test'], ['bin/rails test']],
      );
    });
  });

  it.effect('a gate the catalog already lists is not added twice', () => {
    return Effect.gen(function* () {
      const root = yield* repository(
        'api',
        [
          {
            ...TRANSLATIONS,
            gate: 'bin/rubocop',
          },
        ],
        {
          'package.json': {
            scripts: {
              'check:translations': 'node check.js',
            },
          },
        },
      );

      const resolved = yield* resolveIn(root, []);

      assert.deepStrictEqual(resolved.lines, ['bin/rspec', 'bin/rubocop', 'bin/packwerk check']);
    });
  });

  it.effect('a repository without a configuration is named and exits 2', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const resolved = yield* resolveIn(root, []);

      assert.strictEqual(resolved.code, 2);
      assert.include(resolved.errors, 'Fix:');
    });
  });

  it.effect('an unknown option is a usage error', () => {
    return Effect.gen(function* () {
      const root = yield* repository('api', [], {});
      const failed = yield* runHarnessKit(['gates', 'resolve', '--manifest', 'x'], Effect.succeed('')).pipe(inProject(root), Effect.flip);

      assert.deepStrictEqual(refusalsOf(failed), ['Unrecognized flag: --manifest in command harness-kit gates resolve']);
    });
  });

  it.effect('a derived gate whose file cannot be read fails the resolve, naming the file', () => {
    return Effect.gen(function* () {
      const root = yield* repository('api', [TRANSLATIONS], {
        'package.json/README.md': 'a folder, not a file\n',
      });

      const resolved = yield* resolveIn(root, []);

      assert.strictEqual(resolved.code, 1);
      assert.include(resolved.errors, 'package.json could not be read');
    });
  });
});
