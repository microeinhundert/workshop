import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, String } from 'effect';

import { commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, type LintProject, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A linter that is told the changed files, and one that is told the commit they are counted from.
 */
const CONFIG = lintConfig({
  linters: [
    {
      glob: '**/*.ts',
      run: ['first', '{files}'],
    },
    {
      glob: '**/*.ts',
      run: ['second', '{diff_base}'],
    },
  ],
  when: 'always',
});

/**
 * A linter that finds the changed files itself and refuses to check more than two of them.
 */
const LIMITED_LINTER = unindent`
  #!/bin/sh
  count=$(git diff --name-only "$1" | wc -l | tr -d ' ')
  [ "$count" -le 2 ] && exit 0
  echo "$count files are more than 2: lint them by hand"
  exit 1
`;

/**
 * Commits files in the middle of the session.
 */
const commitInSession = Effect.fnUntraced(function* (root: string, files: FileTree) {
  yield* writeFiles(root, files);

  return yield* commitAll(root, 'in the session', '2026-02-02T10:00:00Z');
});

/**
 * What a checkout of `main` is after others merged files in the middle of the
 * session and it was brought up to date, its `origin/main` too; the new commit.
 */
const mergeByOthers = Effect.fnUntraced(function* (root: string, files: FileTree) {
  const commit = yield* commitInSession(root, files);
  yield* git(root, ['push', '--quiet', 'origin', 'main']);

  return commit;
});

/**
 * A project whose `origin/main` holds all that was committed before the session.
 */
const pushedProject = Effect.fnUntraced(function* (...[config, files]: Parameters<typeof lintProject>) {
  const project = yield* lintProject(config, files);
  yield* git(project.root, ['push', '--quiet', 'origin', 'main']);

  return project;
});

/**
 * The calls of both linters for the given files and commit.
 */
const callsOn = ({ root }: LintProject, files: readonly string[], commit: string) => {
  const names = Array.map(files, (file) => {
    return `[${file}]`;
  });

  return [`first in ${root}: ${Array.join(names, ' ')}`, `second in ${root}: [${commit}]`];
};

layer(SESSION_STATE_LAYER)('what lint-on-stop counts as the session’s once others have merged', (it) => {
  it.effect(
    'a checkout of main that took in what others merged has nothing to lint, and then only what the session edits and commits there',
    () => {
      return Effect.gen(function* () {
        const project = yield* pushedProject(CONFIG);

        const merged = yield* mergeByOthers(project.root, {
          'merged.ts': 'bad\n',
        });

        const untouched = yield* lintStop(project);

        yield* commitInSession(project.root, {
          'committed.ts': 'one\n',
        });
        yield* writeFiles(project.root, {
          'edited.ts': 'one\n',
        });
        const changed = yield* lintStop(project);

        assert.deepStrictEqual(untouched.calls, []);
        assert.strictEqual(untouched.blocked, '');
        assert.deepStrictEqual(changed.calls, callsOn(project, ['committed.ts', 'edited.ts'], merged));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a branch in a linked worktree that merged main in is linted for the session’s commits and edits, those before the merge too',
    () => {
      return Effect.gen(function* () {
        const project = yield* pushedProject(CONFIG);

        const linked: LintProject = {
          ...project,
          root: `${project.bin}/linked`,
        };

        yield* git(project.root, ['worktree', 'add', '--quiet', '-b', 'topic', linked.root]);
        yield* commitInSession(linked.root, {
          'before.ts': 'one\n',
        });

        const merged = yield* mergeByOthers(project.root, {
          'merged.ts': 'bad\n',
        });

        yield* git(linked.root, ['merge', '--quiet', '--no-edit', 'origin/main']);
        yield* commitInSession(linked.root, {
          'after.ts': 'one\n',
        });
        yield* writeFiles(linked.root, {
          'edited.ts': 'one\n',
        });

        const outcome = yield* lintStop(linked);

        assert.deepStrictEqual(outcome.calls, callsOn(linked, ['after.ts', 'before.ts', 'edited.ts'], merged));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a branch with work from before the session that merged main in is linted for neither of the two',
    () => {
      return Effect.gen(function* () {
        const project = yield* pushedProject(CONFIG);

        yield* git(project.root, ['switch', '--quiet', '--create', 'topic']);
        yield* writeFiles(project.root, {
          'earlier.ts': 'bad\n',
        });
        yield* commitAll(project.root, 'before the session', '2026-01-20T10:00:00Z');

        yield* git(project.root, ['switch', '--quiet', 'main']);

        const merged = yield* mergeByOthers(project.root, {
          'merged.ts': 'bad\n',
        });

        yield* git(project.root, ['switch', '--quiet', 'topic']);
        yield* git(project.root, ['merge', '--quiet', '--no-edit', 'origin/main'], {
          GIT_COMMITTER_DATE: '2026-02-03T10:00:00Z',
        });
        const untouched = yield* lintStop(project);

        yield* writeFiles(project.root, {
          'edited.ts': 'one\n',
        });
        const changed = yield* lintStop(project);

        assert.deepStrictEqual(untouched.calls, []);
        assert.deepStrictEqual(changed.calls, callsOn(project, ['edited.ts'], merged));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'such a branch is linted for what the session did to its files, a deletion and a file put back as main has it too, whatever was merged before the session started',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const project = yield* pushedProject(CONFIG, {
          'put-back.ts': 'of main\n',
        });

        yield* git(project.root, ['switch', '--quiet', '--create', 'topic']);
        yield* writeFiles(project.root, {
          'deleted.ts': 'one\n',
          'earlier.ts': 'one\n',
          'put-back.ts': 'of the branch\n',
        });
        yield* commitAll(project.root, 'before the session', '2026-01-20T10:00:00Z');

        yield* git(project.root, ['switch', '--quiet', 'main']);
        yield* writeFiles(project.root, {
          'merged.ts': 'one\n',
        });
        const merged = yield* commitAll(project.root, 'merged before the session', '2026-01-25T10:00:00Z');
        yield* git(project.root, ['push', '--quiet', 'origin', 'main']);

        yield* git(project.root, ['switch', '--quiet', 'topic']);
        yield* git(project.root, ['merge', '--quiet', '--no-edit', 'origin/main']);
        const untouched = yield* lintStop(project);

        yield* fileSystem.remove(`${project.root}/deleted.ts`);
        yield* commitAll(project.root, 'in the session', '2026-02-02T10:00:00Z');
        const deleted = yield* lintStop(project);

        yield* commitInSession(project.root, {
          'put-back.ts': 'of main\n',
        });
        const putBack = yield* lintStop(project);

        assert.deepStrictEqual(untouched.calls, []);
        assert.deepStrictEqual(deleted.calls, [`second in ${project.root}: [${merged}]`]);
        assert.deepStrictEqual(Array.drop(putBack.calls, 1), callsOn(project, ['put-back.ts'], merged));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a branch whose pull request was merged with a merge commit after it took main in has nothing to lint',
    () => {
      return Effect.gen(function* () {
        const project = yield* pushedProject(CONFIG);

        yield* git(project.root, ['switch', '--quiet', '--create', 'topic']);
        yield* commitInSession(project.root, {
          'own.ts': 'one\n',
        });
        yield* git(project.root, ['branch', 'requested']);

        yield* git(project.root, ['switch', '--quiet', 'main']);
        yield* mergeByOthers(project.root, {
          'merged.ts': 'bad\n',
        });

        yield* git(project.root, ['switch', '--quiet', 'topic']);
        yield* git(project.root, ['merge', '--quiet', '--no-edit', 'origin/main']);

        yield* git(project.root, ['switch', '--quiet', 'main']);
        yield* git(project.root, ['merge', '--quiet', '--no-edit', 'requested']);
        yield* git(project.root, ['push', '--quiet', 'origin', 'main']);
        yield* git(project.root, ['switch', '--quiet', 'topic']);

        const outcome = yield* lintStop(project);

        assert.deepStrictEqual(outcome.calls, []);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter that refuses more files than its limit holds no turn for those of others, and one turn for the session’s own',
    () => {
      return Effect.gen(function* () {
        const project = yield* pushedProject(
          lintConfig({
            linters: [
              {
                glob: '**/*.ts',
                run: ['limited', '{diff_base}'],
              },
            ],
          }),
        );

        yield* writeProgram(project, 'limited', LIMITED_LINTER);
        yield* mergeByOthers(project.root, {
          'merged-1.ts': 'one\n',
          'merged-2.ts': 'one\n',
          'merged-3.ts': 'one\n',
        });
        yield* writeFiles(project.root, {
          'merged-1.ts': 'two\n',
        });
        const merged = yield* lintStop(project);

        yield* commitInSession(project.root, {
          'own-1.ts': 'one\n',
          'own-2.ts': 'one\n',
        });
        const own = yield* lintStop(project);
        const again = yield* lintStop(project);

        assert.strictEqual(merged.blocked, '');
        assert.isTrue(String.includes(own.blocked, '3 files are more than 2: lint them by hand'));
        assert.strictEqual(again.blocked, '');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
