import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Array, Effect, Path, Predicate, Schema, Struct } from 'effect';

import { runChecks, type RunOptions } from '#src/features/check/lib/check-run.ts';
import { ChecksUnknown } from '#src/features/check/model/check-failures.ts';
import { CheckIdSchema } from '#src/features/check/model/check.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { type FileTree, temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';
import { FORBIDDEN_FILE } from '#tests/helpers/stand-in-check.ts';

/**
 * A repository that tracks a secret and a key, configured to forbid both: the secret's entry with a hint and a rule
 * document, the key's without.
 */
const FORBIDDING_REPOSITORY: FileTree = {
  '.env': 'TOKEN=1\n',
  id_rsa: 'key\n',
  'package.json': {
    name: 'root',
    workspaces: ['packages/*'],
  },
  'workspace-checks.config.json': {
    checks: [
      {
        hint: 'Move it to the vault.',
        id: 'secrets',
        options: {
          files: ['.env'],
        },
        ruleDoc: 'docs/secrets.md',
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
 * The Violations of the repository with the given files beside the forbidding one, run as the command line runs them.
 */
const runIn = Effect.fnUntraced(function* (files: FileTree, options: Omit<RunOptions, 'root'> = {}) {
  const path = yield* Path.Path;
  const root = yield* temporaryRepository(Struct.assign(FORBIDDING_REPOSITORY, files));
  const config = yield* loadConfig([FORBIDDEN_FILE], path.join(root, 'workspace-checks.config.json'));

  return yield* runChecks(
    config,
    Struct.assign(options, {
      root,
    }),
  );
});

layer(NodeServices.layer)('runChecks', (it) => {
  it.effect("reports each Violation with its entry's id, subject, message and fix, the entry's hint replacing the fix and its ruleDoc named after it", () => {
    return Effect.gen(function* () {
      const run = yield* runIn({});

      assert.deepStrictEqual(run.violations, [
        {
          entry: CheckIdSchema.make('secrets'),
          fix: 'Move it to the vault.\nSee docs/secrets.md.',
          message: '.env is tracked, but the repository must not hold it.',
          subject: '.env',
        },
        {
          entry: CheckIdSchema.make('keys'),
          fix: 'Delete id_rsa.',
          message: 'id_rsa is tracked, but the repository must not hold it.',
          subject: 'id_rsa',
        },
      ]);

      assert.deepStrictEqual(run.ran, [CheckIdSchema.make('secrets'), CheckIdSchema.make('keys')]);
    });
  });

  it.effect("fills the placeholders of an entry's hint from each Violation: its subject, its entry, the configuration file and the Check's own fix", () => {
    return Effect.gen(function* () {
      const run = yield* runIn({
        'workspace-checks.config.json': {
          checks: [
            {
              hint: '{fix} Or list {subject} under {entry} in {config}; {subject} stays meanwhile.',
              id: 'keys',
              options: {
                files: ['id_rsa'],
              },
              use: 'forbidden-file',
            },
          ],
        },
      });

      assert.deepStrictEqual(
        Array.map(run.violations, (violation) => {
          return violation.fix;
        }),
        ['Delete id_rsa. Or list id_rsa under keys in workspace-checks.config.json; id_rsa stays meanwhile.'],
      );
    });
  });

  it.effect('compares the Violations with the baseline: those it lacks are new, and recorded ones that no longer occur are stale', () => {
    return Effect.gen(function* () {
      const run = yield* runIn({
        'workspace-checks.baseline.json': {
          retired: ['notes.txt'],
          secrets: ['.env', 'gone.txt'],
        },
      });

      assert.deepStrictEqual(
        Array.map(run.newViolations, (violation) => {
          return violation.subject;
        }),
        ['id_rsa'],
      );

      assert.deepStrictEqual(run.staleEntries, [
        {
          entry: CheckIdSchema.make('retired'),
          subject: 'notes.txt',
        },
        {
          entry: CheckIdSchema.make('secrets'),
          subject: 'gone.txt',
        },
      ]);
    });
  });

  it.effect('reports a baseline that records every Violation but not in the order baseline sync writes as unsorted', () => {
    return Effect.gen(function* () {
      const unsorted = yield* runIn({
        'workspace-checks.baseline.json': {
          secrets: ['.env'],
          // oxlint-disable-next-line perfectionist/sort-objects -- the order a sync would not write is the point.
          keys: ['id_rsa'],
        },
      });

      const sorted = yield* runIn({
        'workspace-checks.baseline.json': {
          keys: ['id_rsa'],
          secrets: ['.env'],
        },
      });

      assert.deepStrictEqual(
        Array.map([unsorted, sorted], (run) => {
          return [run.newViolations.length, run.staleEntries.length, run.unsorted];
        }),
        [
          [0, 0, true],
          [0, 0, false],
        ],
      );
    });
  });

  it.effect('reads a missing baseline as empty', () => {
    return Effect.gen(function* () {
      const run = yield* runIn({});

      assert.deepStrictEqual(run.newViolations, run.violations);
      assert.deepStrictEqual(run.staleEntries, []);
    });
  });

  it.effect('runs only the given Checks and compares only their part of the baseline', () => {
    return Effect.gen(function* () {
      const run = yield* runIn(
        {
          'workspace-checks.baseline.json': {
            keys: ['old_key'],
            secrets: ['gone.txt'],
          },
        },
        {
          checks: ['secrets'],
        },
      );

      assert.deepStrictEqual(run.ran, [CheckIdSchema.make('secrets')]);

      assert.deepStrictEqual(
        Array.map(run.newViolations, (violation) => {
          return violation.entry;
        }),
        ['secrets'],
      );

      assert.deepStrictEqual(run.staleEntries, [
        {
          entry: CheckIdSchema.make('secrets'),
          subject: 'gone.txt',
        },
      ]);
    });
  });

  it.effect('fails with BaselineInvalid when the baseline file holds no baseline', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runIn({
          'workspace-checks.baseline.json': {
            secrets: '.env',
          },
        }),
      );

      assertTrue(Predicate.isTagged(failure, 'BaselineInvalid'));
    });
  });

  it.effect('fails with ChecksUnknown, naming the configured ids, when it is asked for a Check no entry has', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        runIn(
          {},
          {
            checks: ['secrets', 'secret'],
          },
        ),
      );

      assert.deepStrictEqual(Schema.is(ChecksUnknown)(failure) ? [failure.message, failure.fix] : failure, ['No entry of the configuration has the id secret.', 'Name the Check by the id of its entry: secrets, keys.']);
    });
  });
});
