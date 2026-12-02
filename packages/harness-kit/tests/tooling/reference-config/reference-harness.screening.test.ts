import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { Array, Effect, Path, Tuple } from 'effect';

import { CLASSIFY_COMMAND_OPERATION } from '#src/features/forge/model/forge-operations.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { HookRun } from '#src/features/testing/lib/hook-run.ts';
import { bashFromSubagent, bashIn, inOrder } from '#tests/helpers/command-guards.ts';
import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { editIn } from '#tests/helpers/protected-project.ts';
import { encodedAnswer, referenceWorld } from '#tests/helpers/reference-harness.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A GitOps repository: a kustomization at its root and a manifest tree.
 */
const GITOPS_FILES = {
  'apps/web/deployment.yaml': 'kind: Deployment\n',
  'kustomization.yaml': 'resources: []\n',
};

/**
 * A web repository on pnpm.
 */
const NODE_FILES = {
  'package.json': {
    name: 'web-app',
    packageManager: 'pnpm@10.0.0',
  },
  'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
};

/**
 * A Rails repository.
 */
const RUBY_FILES = {
  'db/migrate/.keep': '',
  Gemfile: "source 'https://rubygems.org'\n",
};

/**
 * The exit codes of the hook for Bash commands run at a world's root.
 */
const exitCodes = <Failure, Requirements>(root: string, run: (input: HookInput) => Effect.Effect<HookRun, Failure, Requirements>, commands: readonly string[]) => {
  return inOrder(commands, (command) => {
    return Effect.map(run(bashIn(command, root)), (answer) => {
      return answer.exitCode;
    });
  });
};

layer(SESSION_STATE_LAYER)('The reference configuration screens tool calls', (it) => {
  it.effect(
    'P4: refuses changing cluster commands, deploy-tool commands, database drops and another package manager, and passes their safe neighbours',
    () => {
      return Effect.gen(function* () {
        const gitops = yield* referenceWorld({
          repository: GITOPS_FILES,
        });

        const web = yield* referenceWorld({
          repository: NODE_FILES,
        });

        const rails = yield* referenceWorld({
          repository: RUBY_FILES,
        });

        const clusterCodes = yield* exitCodes(gitops.root, gitops.run, ['kubectl delete pod web-1', 'opsctl kr web', 'argocd app sync web', 'kubectl version']);
        const webCodes = yield* exitCodes(web.root, web.run, ['npm install', 'pnpm install']);
        const railsCodes = yield* exitCodes(rails.root, rails.run, ['bin/rails db:drop', 'bin/rails db:migrate']);

        assert.deepStrictEqual(
          [clusterCodes, webCodes, railsCodes],
          [
            [2, 2, 2, 0],
            [2, 0],
            [2, 0],
          ],
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P5: refuses a commit or a push on a shared branch, a stash that can lose work, a bypassed hook and a squash onto a preview branch',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld({
          repository: NODE_FILES,
        });

        const onMain = yield* world.run(bashIn('git commit -m wip', world.root));
        const sharedCodes = yield* exitCodes(world.root, world.run, ['git push origin main', 'git stash pop', 'git status']);
        yield* git(world.root, ['checkout', '--quiet', '-b', 'feature/proj-12-login']);
        const workCodes = yield* exitCodes(world.root, world.run, ['git commit --no-verify -m "Add the login form"', 'git commit -m "Add the login form"']);
        yield* git(world.root, ['checkout', '--quiet', '-b', 'preview']);
        const previewCodes = yield* exitCodes(world.root, world.run, ['git merge --squash feature/proj-12-login', 'git merge feature/proj-12-login']);

        assert.include(onMain.stderr, 'this commit would land on main, a shared branch');
        assert.deepStrictEqual([onMain.exitCode, sharedCodes, workCodes, previewCodes], [2, [2, 2, 0], [2, 0], [2, 0]]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P6: a read-only agent may not commit, and no subagent switches the branch',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld();

        const codes = yield* inOrder([Tuple.make('git commit -m wip', 'Explore'), Tuple.make('git log', 'Explore'), Tuple.make('git checkout -b feature/proj-12-login', 'general-purpose')], ([command, agentType]) => {
          return Effect.map(world.run(bashFromSubagent(command, agentType, world.root)), (run) => {
            return run.exitCode;
          });
        });

        assert.deepStrictEqual(codes, [2, 0, 2]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P7: refuses a shell write to the settings, an edit of a mirrored record and, in a GitOps repository, an edit outside the manifest trees',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const world = yield* referenceWorld({
          repository: {
            ...GITOPS_FILES,
            'docs/decisions/0001-use-gitops.md': '---\nsource: https://wiki.example.com/decisions/1\n---\n# Use GitOps\n',
          },
        });

        const settings = yield* world.run(bashIn('echo {} > .claude/settings.json', world.root));
        const mirror = yield* world.run(editIn(world.root, 'Edit', path.join(world.root, 'docs/decisions/0001-use-gitops.md')));
        const outside = yield* world.run(editIn(world.root, 'Write', path.join(world.root, 'src/app.rb')));
        const manifest = yield* world.run(editIn(world.root, 'Edit', path.join(world.root, 'apps/web/deployment.yaml')));

        assert.include(mirror.stderr, 'Edit the record at its source: https://wiki.example.com/decisions/1');
        assert.deepStrictEqual(
          Array.map([settings, mirror, outside, manifest], (run) => {
            return run.exitCode;
          }),
          [2, 2, 2, 0],
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P8: refuses a merge from a GitOps working copy, as the forge classifies it',
    () => {
      return Effect.gen(function* () {
        const merge = yield* encodedAnswer(CLASSIFY_COMMAND_OPERATION.response, {
          kind: 'merge',
        });

        const world = yield* referenceWorld({
          forge: {
            classify_command: merge,
          },
          repository: GITOPS_FILES,
        });

        const run = yield* world.run(bashIn('gh pr merge 12', world.root));

        assert.strictEqual(run.exitCode, 2);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P9: refuses a new migration whose timestamp is not the time it is written',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const world = yield* referenceWorld({
          repository: RUBY_FILES,
        });

        const run = yield* world.run(editIn(world.root, 'Write', path.join(world.root, 'db/migrate/20000101000000_add_users.rb')));

        assert.strictEqual(run.exitCode, 2);
        assert.include(run.stderr, '20000101000000');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
