import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import type { FileTree } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Layer, Path, Tuple } from 'effect';

import { GIT_CONVENTIONS } from '#src/features/git/model/git-conventions.ts';
import { inMemorySessionState } from '#src/features/testing/api/in-memory-session-state.ts';
import { runHook } from '#src/features/testing/lib/hook-run.ts';
import { bashFromSubagent, bashIn, inOrder } from '#tests/helpers/command-guards.ts';
import { configProject, inProject } from '#tests/helpers/config-files.ts';

/**
 * A configuration that spreads the git-conventions preset and adds a forge guard for GitOps folders and a merge-method
 * rule for Node folders.
 */
const CONVENTIONS_CONFIG = unindent`
  import { defineConfig, GIT_CONVENTIONS } from '@microeinhundert/harness-kit';

  export default defineConfig({
    policies: [
      ...GIT_CONVENTIONS,
      { id: 'forge-guard', stack: 'kustomize', use: 'forge-guard' },
      { id: 'merge-method', options: { rules: [{ forbid: ['squash'], onto: ['staging'] }] }, stack: 'node', use: 'merge-method' },
    ],
  });
`;

/**
 * A git repository's minimal files, which git reads as a repository with an `origin` remote and `HEAD` on `main`.
 */
const GIT_FILES: FileTree = {
  '.git/config': '[core]\n\trepositoryformatversion = 0\n[remote "origin"]\n\turl = git@forge.example:team/app.git\n',
  '.git/HEAD': 'ref: refs/heads/main\n',
  '.git/objects/.keep': '',
  '.git/refs/heads/.keep': '',
};

/**
 * A project with the configuration and the given files; the folder of the session, below it, and the configuration's
 * path.
 */
const projectWith = Effect.fnUntraced(function* (files: FileTree, session: string = '.') {
  const path = yield* Path.Path;

  const root = yield* configProject({
    ...files,
    'harness.config.ts': CONVENTIONS_CONFIG,
  });

  return {
    config: path.join(root, 'harness.config.ts'),
    folder: path.join(root, session),
  };
});

/**
 * How the hook answers a Bash command in a project: its exit code and standard error.
 */
const answerIn = Effect.fnUntraced(function* (files: FileTree, command: string, session: string = '.') {
  const { config, folder } = yield* projectWith(files, session);
  const run = yield* runHook(config, bashIn(command, folder)).pipe(inProject(folder));

  return Tuple.make(run.exitCode, run.stderr);
});

/**
 * The exit codes of the hook for Bash commands of the `Explore` agent in a project.
 */
const exploreCodes = Effect.fnUntraced(function* (files: FileTree, commands: readonly string[]) {
  const { config, folder } = yield* projectWith(files);

  return yield* inOrder(commands, (command) => {
    return runHook(config, bashFromSubagent(command, 'Explore', folder)).pipe(
      inProject(folder),
      Effect.map(({ exitCode }) => {
        return exitCode;
      }),
    );
  });
});

layer(Layer.merge(NodeServices.layer, inMemorySessionState([])), {
  buildPerTest: true,
})('GIT_CONVENTIONS', (it) => {
  it.effect('names the git and agent guards, without the team-specific merge-method and forge-guard', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(
        Array.map(GIT_CONVENTIONS, ({ use }) => {
          return use;
        }),
        ['branch-name', 'push-target', 'stash-safety', 'commit-subject', 'readonly-agents', 'branch-switch'],
      );
    });
  });

  it.effect('runs its guards from a configuration that spreads it, on the repository’s own git', () => {
    return Effect.gen(function* () {
      const [commitCode, commitError] = yield* answerIn(GIT_FILES, 'git commit -m wip');
      const [statusCode] = yield* answerIn(GIT_FILES, 'git status');
      const [stashCode] = yield* answerIn(GIT_FILES, 'git stash pop');

      assert.deepStrictEqual([commitCode, statusCode, stashCode], [2, 0, 2]);
      assert.include(commitError, 'Blocked: this commit would land on main, a shared branch.');
    });
  });

  it.effect('keeps the forge guard to GitOps folders: refused in a subfolder of a kustomize repository, passed in Node, Ruby, unknown and non-repository folders', () => {
    return Effect.gen(function* () {
      const [opsCode] = yield* answerIn(
        {
          ...GIT_FILES,
          'apps/web/README.md': 'web\n',
          'clusters/prod/kustomization.yaml': 'resources: []\n',
        },
        'gh pr merge 12',
        'apps/web',
      );

      const others = yield* inOrder(
        [
          {
            ...GIT_FILES,
            'package.json': '{}\n',
          },
          {
            ...GIT_FILES,
            Gemfile: "source 'https://rubygems.org'\n",
          },
          GIT_FILES,
          {
            'notes.md': 'notes\n',
          },
        ],
        (files) => {
          return Effect.map(answerIn(files, 'gh pr merge 12'), ([code]) => {
            return code;
          });
        },
      );

      assert.deepStrictEqual([opsCode, ...others], [2, 0, 0, 0, 0]);
    });
  });

  it.effect('keeps the merge-method rule to Node folders: inert in a Rails copy, refusing in a pnpm copy', () => {
    return Effect.gen(function* () {
      const [railsCode] = yield* answerIn(
        {
          ...GIT_FILES,
          Gemfile: "source 'https://rubygems.org'\n",
        },
        'gh pr merge 12 --squash',
      );

      const [pnpmCode, pnpmError] = yield* answerIn(
        {
          ...GIT_FILES,
          'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
        },
        'gh pr merge 12 --squash',
      );

      assert.deepStrictEqual([railsCode, pnpmCode], [0, 2]);
      assert.include(pnpmError, 'Blocked: a squash merge of pull request 12 is refused until its base branch is known.');
    });
  });

  it.effect('reads an agent’s commands as GitHub’s CLI does when the configuration names no forge adapter', () => {
    return Effect.gen(function* () {
      const codes = yield* exploreCodes(GIT_FILES, ['ls', 'gh pr view 12', 'gh pr ready 12', 'git push']);

      assert.deepStrictEqual(codes, [0, 0, 2, 2]);
    });
  });
});
