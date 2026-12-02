import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option, Path } from 'effect';

import { PR_GET_OPERATION } from '#src/features/forge/model/forge-operations.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { postToolUseEdit } from '#src/features/testing/lib/hook-payloads.ts';
import type { HookRun } from '#src/features/testing/lib/hook-run.ts';
import { GET_ISSUE_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import { commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { bashAfter, issueOf, mcpCall, pullRequestOf, stopWith } from '#tests/helpers/hand-off-checks.ts';
import { answer, encodedAnswer, referenceWorld } from '#tests/helpers/reference-harness.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A web repository on pnpm, without its packages installed.
 */
const NODE_FILES = {
  'package.json': {
    name: 'web-app',
    packageManager: 'pnpm@10.0.0',
  },
  'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
};

/**
 * The work branch of the stand-in issue `PROJ-12`.
 */
const WORK_BRANCH = 'feature/proj-12-login';

/**
 * Records an edit of a file in a world's working copy, as the session's `PostToolUse` call of the edit does.
 */
const editedBy = Effect.fnUntraced(function* <Failure, Requirements>(root: string, run: (input: HookInput) => Effect.Effect<HookRun, Failure, Requirements>, file: string) {
  const path = yield* Path.Path;

  yield* writeFiles(root, {
    [file]: 'export {};\n',
  });

  yield* run({
    ...postToolUseEdit(path.join(root, file)),
    cwd: root,
  });
});

/**
 * Commits a file on the work branch and pushes the branch to `origin`.
 */
const pushedWork = Effect.fnUntraced(function* (root: string) {
  yield* git(root, ['checkout', '--quiet', '-b', WORK_BRANCH]);
  yield* writeFiles(root, {
    'apps/web/login.ts': 'export {};\n',
  });
  yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');
  yield* git(root, ['push', '--quiet', '-u', 'origin', WORK_BRANCH]);
});

layer(SESSION_STATE_LAYER)('The reference configuration hands a turn off', (it) => {
  it.effect(
    'P11, P12: a stop after an uncommitted change of the web app is blocked until lint can run and the work is committed and pushed',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld({
          repository: NODE_FILES,
        });

        yield* git(world.root, ['checkout', '--quiet', '-b', WORK_BRANCH]);
        yield* editedBy(world.root, world.run, 'apps/web/index.ts');
        const stopCall = yield* stopWith(world.root);
        const stop = yield* world.run(stopCall);

        assert.strictEqual(stop.exitCode, 0);
        assert.include(stop.stdout, '"decision":"block"');
        assert.include(stop.stdout, 'has no `node_modules/.bin/turbo`, so it cannot run.\\nFix: Run `pnpm install`');
        assert.include(stop.stdout, '`feature/proj-12-login` in');
        assert.include(stop.stdout, 'holds work that is only on this machine: 1 changed file(s) not committed.');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P13: a stop on a pushed work branch without a pull request is blocked with the command that opens one',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld({
          repository: NODE_FILES,
        });

        yield* pushedWork(world.root);
        yield* world.run(bashAfter(`git push -u origin ${WORK_BRANCH}`, world.root));
        const stopCall = yield* stopWith(world.root);
        const stop = yield* world.run(stopCall);

        assert.include(stop.stdout, '"decision":"block"');
        assert.include(stop.stdout, 'gh pr create --draft --base main');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P14: a stop whose reply names an issue or a pull request without its link is blocked',
    () => {
      return Effect.gen(function* () {
        const world = yield* referenceWorld();

        yield* editedBy(world.root, world.run, 'notes.md');
        const stopCall = yield* stopWith(world.root, '', Option.some('Fixed PROJ-123 in #7.'));
        const stop = yield* world.run(stopCall);

        assert.include(stop.stdout, 'Bare reference: PROJ-123, #7.');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P15: a stop after a push whose draft pull request’s issue still waits to start is blocked with the transition that fixes it',
    () => {
      return Effect.gen(function* () {
        const draft = yield* encodedAnswer(
          PR_GET_OPERATION.response,
          pullRequestOf(WORK_BRANCH, {
            base: 'main',
            draft: true,
          }),
        );

        const waiting = yield* encodedAnswer(
          GET_ISSUE_OPERATION.response,
          issueOf('PROJ-12', {
            status: {
              category: 'to_do',
              name: 'To Do',
            },
          }),
        );

        const world = yield* referenceWorld({
          forge: {
            pr_get: draft,
          },
          repository: NODE_FILES,
          tracker: {
            get_issue: waiting,
          },
        });

        yield* pushedWork(world.root);
        yield* world.run(bashAfter(`git push -u origin ${WORK_BRANCH}`, world.root));
        const stopCall = yield* stopWith(world.root);
        const stop = yield* world.run(stopCall);

        assert.include(stop.stdout, 'Pull request #7 is open as a draft, and PROJ-12 still reads `To Do`; it belongs in the in_flight role, `In Progress`.');
        assert.include(stop.stdout, 'harness-kit tracker transition PROJ-12 \\"In Progress\\"');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'P16: a tracker write that leaves an issue in progress without its required fields is answered with a fix per gap',
    () => {
      return Effect.gen(function* () {
        const incomplete = yield* encodedAnswer(GET_ISSUE_OPERATION.response, issueOf('PROJ-7'));

        const world = yield* referenceWorld({
          tracker: {
            active_sprint: answer({
              sprint: null,
            }),
            children: answer({
              parents: [],
            }),
            get_issue: incomplete,
          },
        });

        const write = yield* world.run(
          mcpCall(
            {
              input: {
                issueIdOrKey: 'PROJ-7',
              },
              response: {
                key: 'PROJ-7',
              },
              tool: 'mcp__tracker__update_issue',
            },
            world.root,
          ),
        );

        assert.include(write.stdout, 'PROJ-7: no owner');
        assert.include(write.stdout, 'PROJ-7: no estimate');
        assert.include(write.stdout, 'PROJ has no open sprint');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
