import { assert, layer } from '@effect/vitest';
import { runProcess } from '@studio/effect-kit';
import { writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import type { HookPolicyList } from '#src/features/hook/model/hook-policies.ts';
import { answerTo, bashIn, editIn, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The current time in every test, in milliseconds since the epoch: 2026-11-30 at noon UTC.
 */
const NOW_MILLIS = 1_796_040_000_000;

/**
 * The name pattern of a Rails migration: its version, fourteen digits, before the first underscore.
 */
const MIGRATION_NAME = String.raw`^(\d{14})_`;

/**
 * A configuration that checks the timestamp of every new Rails migration.
 */
const MIGRATION_CONFIG = {
  policies: [
    {
      id: 'timestamped-migration',
      options: {
        glob: '**/db/migrate/*.rb',
        nameRegex: MIGRATION_NAME,
        timestampWithinMinutes: 15,
      },
      use: 'new-file',
    },
  ],
};

/**
 * Runs git in a folder with a fixed identity, so a commit needs no configuration; a git that fails fails the test at
 * its setup.
 */
const git = Effect.fnUntraced(function* (cwd: string, args: readonly string[]) {
  const run = yield* runProcess(
    ChildProcess.make('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], {
      cwd,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* Effect.die(`git ${Array.join(args, ' ')} exited with ${run.exitCode}: ${run.stderr}`);
  }

  return run.stdout;
});

/**
 * A Rails repository in git at {@link NOW_MILLIS}: a committed migration, one committed and then deleted, and an untracked one.
 */
const railsProject = Effect.gen(function* () {
  yield* TestClock.setTime(NOW_MILLIS);

  const project = yield* protectedProject(MIGRATION_CONFIG, {
    'db/migrate/20200101000000_create_users.rb': 'class CreateUsers; end\n',
    'db/migrate/20200202000000_drop_carts.rb': 'class DropCarts; end\n',
  });

  yield* git(project.root, ['init', '--quiet', '--initial-branch=main']);
  yield* git(project.root, ['add', '.']);
  yield* git(project.root, ['commit', '--quiet', '-m', 'first']);
  yield* git(project.root, ['rm', '--quiet', 'db/migrate/20200202000000_drop_carts.rb']);
  yield* git(project.root, ['commit', '--quiet', '-m', 'drop the carts migration']);

  yield* writeFiles(project.root, {
    'db/migrate/20200303000000_add_orders.rb': 'class AddOrders; end\n',
  });

  const list = yield* projectPolicies(project);

  return {
    list,
    root: project.root,
  };
});

/**
 * Whether the Policies refuse writing each of the given files with the Write tool from the given folder.
 */
const writeRefusals = (list: HookPolicyList, cwd: string, files: readonly string[]) => {
  return Effect.forEach(
    files,
    (file) => {
      return Effect.map(answerTo(list, editIn(cwd, 'Write', file)), (answer) => {
        return answer !== 'allowed';
      });
    },
    {
      concurrency: 1,
    },
  );
};

layer(SESSION_STATE_LAYER)('new-file', (it) => {
  it.effect('lets a new migration through whose timestamp is now, five minutes ago or five minutes ahead', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* railsProject;
      const files = ['db/migrate/20261130120000_a.rb', 'db/migrate/20261130115500_b.rb', 'db/migrate/20261130120500_c.rb'];

      const refused = yield* writeRefusals(list, root, files);

      assert.deepStrictEqual(refused, [false, false, false]);
    });
  });

  it.effect("refuses yesterday's date, local time an hour off, half an hour ago, a stale one in a pack or by a relative path, and month 13", () => {
    return Effect.gen(function* () {
      const { list, root } = yield* railsProject;
      const files = ['db/migrate/20261129120000_a.rb', 'db/migrate/20261130130000_b.rb', 'db/migrate/20261130113000_c.rb', 'packs/rewards/db/migrate/20261129120000_d.rb', 'db/migrate/20261399120000_f.rb'];

      const fromRoot = yield* writeRefusals(list, root, files);
      const relative = yield* writeRefusals(list, `${root}/db/migrate`, ['20261129120000_e.rb']);

      assert.deepStrictEqual([...fromRoot, ...relative], Array.replicate(true, files.length + 1));
    });
  });

  it.effect('names the file, its timestamp, the current UTC time and how to get it', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* railsProject;

      const stale = yield* answerTo(list, editIn(root, 'Write', 'db/migrate/20261129120000_a.rb'));
      const invalid = yield* answerTo(list, editIn(root, 'Write', 'db/migrate/20261399120000_f.rb'));

      assert.include(stale, `The new file ${root}/db/migrate/20261129120000_a.rb carries the timestamp 20261129120000, which is not within 15 minutes of the current UTC time, 20261130120000.`);
      assert.include(stale, 'Fix: Name the file with the current UTC time (`date -u +%Y%m%d%H%M%S` prints it, 20261130120000) and write it again.');
      assert.include(invalid, 'carries 20261399120000, which is no UTC time in the form %Y%m%d%H%M%S');
    });
  });

  it.effect('lets a rewrite, an untracked migration moved into a pack, a deleted one restored and a known one moved into a new folder through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* railsProject;
      const files = ['db/migrate/20200101000000_create_users.rb', 'packs/rewards/db/migrate/20200303000000_add_orders.rb', 'db/migrate/20200202000000_drop_carts.rb', 'packs/new/deep/db/migrate/20200101000000_create_users.rb'];

      const refused = yield* writeRefusals(list, root, files);

      assert.deepStrictEqual(refused, [false, false, false, false]);
    });
  });

  it.effect('refuses a known version under another name, untracked or in history, and an unknown stale version beside known ones', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* railsProject;
      const files = ['db/migrate/20200303000000_other.rb', 'db/migrate/20200202000000_other.rb', 'db/migrate/20200404000000_new.rb'];

      const refused = yield* writeRefusals(list, root, files);

      assert.deepStrictEqual(refused, [true, true, true]);
    });
  });

  it.effect('refuses a stale migration outside a git repository', () => {
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOW_MILLIS);

      const project = yield* protectedProject(MIGRATION_CONFIG, {
        'db/migrate/20200101000000_create_users.rb': '',
      });

      const list = yield* projectPolicies(project);

      const refused = yield* writeRefusals(list, project.root, ['db/migrate/20200101000000_other.rb']);

      assert.deepStrictEqual(refused, [true]);
    });
  });

  it.effect('fails open when git cannot read the repository, instead of refusing a migration it cannot judge', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* railsProject;

      yield* writeFiles(root, {
        '.git/index': 'not an index',
      });

      const refused = yield* writeRefusals(list, root, ['db/migrate/20200303000000_other.rb']);

      assert.deepStrictEqual(refused, [false]);
    });
  });

  it.effect('lets files through that are no migration: the schema, a README, a name without a timestamp, and timestamped files elsewhere', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* railsProject;
      const files = ['db/schema.rb', 'db/migrate/README.md', 'db/migrate/add_index.rb', 'app/models/20200101000000_note.rb', 'db/seeds/20200101000000_seed.rb'];

      const refused = yield* writeRefusals(list, root, files);

      assert.deepStrictEqual(refused, Array.replicate(false, files.length));
    });
  });

  it.effect('refuses a stale migration a shell command creates, and lets a move of a known one through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* railsProject;

      const created = yield* answerTo(list, bashIn(root, 'echo "class A; end" > db/migrate/20261129120000_a.rb'));
      const moved = yield* answerTo(list, bashIn(root, 'mv db/migrate/20200303000000_add_orders.rb packs/rewards/db/migrate/'));

      assert.include(created, 'carries the timestamp 20261129120000');
      assert.strictEqual(moved, 'allowed');
    });
  });

  it.effect('checks a migration git knows, moved into a pack, when the exemption is off, and gives the configured hint', () => {
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOW_MILLIS);

      const project = yield* protectedProject({
        policies: [
          {
            id: 'timestamped-migration',
            options: {
              exemptTrackedByGit: false,
              glob: '**/db/migrate/*.rb',
              hint: 'Run bin/rails generate migration NAME.',
              nameRegex: MIGRATION_NAME,
            },
            use: 'new-file',
          },
        ],
      });

      yield* git(project.root, ['init', '--quiet']);
      yield* writeFiles(project.root, {
        'db/migrate/20200101000000_a.rb': '',
      });

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Write', 'packs/x/db/migrate/20200101000000_a.rb'));

      assert.include(answer, 'Fix: Run bin/rails generate migration NAME.');
    });
  });

  it.effect('refuses a configuration whose name pattern is no regular expression', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          {
            id: 'timestamped-migration',
            options: {
              glob: 'db/migrate/*.rb',
              nameRegex: String.raw`^(\d{14}_`,
            },
            use: 'new-file',
          },
        ],
      });

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Write', 'db/migrate/20200101000000_a.rb'));

      assert.include(answer, String.raw`is not a regular expression: ^(\d{14}_`);
    });
  });

  it.effect('a ruby-stack entry checks a migration of the Rails application in a monorepo whose session starts at a root of no stack', () => {
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOW_MILLIS);

      const project = yield* protectedProject(
        {
          policies: [
            {
              id: 'timestamped-migration',
              options: {
                exemptTrackedByGit: false,
                glob: 'db/migrate/*.rb',
                nameRegex: MIGRATION_NAME,
              },
              stack: 'ruby',
              use: 'new-file',
            },
          ],
        },
        {
          'api/Gemfile': "source 'https://rubygems.org'\n",
          'web/package.json': '{}',
        },
      );

      const list = yield* projectPolicies(project);

      const refused = yield* writeRefusals(list, project.root, ['api/db/migrate/20261129120000_a.rb', 'api/db/migrate/20261130120000_b.rb', 'web/db/migrate/20261129120000_c.rb']);
      const byShell = yield* answerTo(list, bashIn(project.root, 'echo "class A; end" > api/db/migrate/20261129120000_a.rb'));

      assert.deepStrictEqual(refused, [true, false, false]);
      assert.include(byShell, `The new file ${project.root}/api/db/migrate/20261129120000_a.rb carries the timestamp 20261129120000`);
    });
  });
});
