import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, type Schema, String } from 'effect';

import { recordTouch } from '#src/features/session/lib/touches.ts';
import { clonedRepository, commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintAnswerTo, lintConfig, type LintProject, lintStop, untouchedLintProject } from '#tests/helpers/lint-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { subagentStopIn } from '#tests/helpers/stop-answers.ts';

/**
 * A linter that takes the TypeScript files below `src/`.
 */
const LINTER = {
  glob: 'src/**/*.ts',
  run: ['first', '{files}'],
};

/**
 * A configuration whose linter also holds subagents of the type `builder`.
 */
const HOLDING_BUILDERS = lintConfig({
  linters: [LINTER],
  subagentTypes: ['builder'],
});

/**
 * A project with the given configuration where a subagent of the session wrote a file the linter objects to.
 */
const projectOfSubagent = Effect.fnUntraced(function* (config: Schema.Json) {
  const project = yield* untouchedLintProject(config);

  yield* writeFiles(project.root, {
    'src/app.ts': 'bad();\n',
  });
  yield* recordTouch(subagentStopIn(project.root, project.bin, 'builder'), project.root);

  return project;
});

/**
 * The answer to the end of the session's subagent, which is of the given type.
 */
const subagentEnd = (project: LintProject, agentType: string = 'builder') => {
  return lintAnswerTo(project, subagentStopIn(project.root, project.bin, agentType));
};

layer(SESSION_STATE_LAYER)('lint-on-stop at the end of a subagent', (it) => {
  it.effect(
    "a subagent of a named type is held with the linter's findings on the files it changed, and let go once the linter passes",
    () => {
      return Effect.gen(function* () {
        const project = yield* projectOfSubagent(HOLDING_BUILDERS);
        const held = yield* subagentEnd(project);

        yield* writeFiles(project.root, {
          'src/app.ts': 'good();\n',
        });
        const letGo = yield* subagentEnd(project);

        assert.include(held.blocked, '`first src/app.ts` failed (exit 1). Fix these issues:\n\nsrc/app.ts:1:bad();');
        assert.include(held.blocked, 'give your whole report again');
        assert.strictEqual(letGo.blocked, '');
        assert.lengthOf(letGo.calls, 2);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a subagent of another type is let go without a run, and so is every subagent where the option is not set',
    () => {
      return Effect.gen(function* () {
        const named = yield* projectOfSubagent(HOLDING_BUILDERS);
        const other = yield* subagentEnd(named, 'Explore');

        const unset = yield* projectOfSubagent(
          lintConfig({
            linters: [LINTER],
          }),
        );

        const builder = yield* subagentEnd(unset);

        assert.deepStrictEqual(
          [other, builder],
          [
            {
              blocked: '',
              calls: [],
              noted: '',
            },
            {
              blocked: '',
              calls: [],
              noted: '',
            },
          ],
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a held subagent that changes nothing is let go at its next end, and one that keeps failing after three blocks',
    () => {
      return Effect.gen(function* () {
        const project = yield* projectOfSubagent(HOLDING_BUILDERS);
        const first = yield* subagentEnd(project);
        const unchanged = yield* subagentEnd(project);

        const later = yield* Effect.forEach(
          ['bad(2);\n', 'bad(3);\n', 'bad(4);\n'],
          Effect.fnUntraced(function* (text) {
            yield* writeFiles(project.root, {
              'src/app.ts': text,
            });

            return yield* subagentEnd(project);
          }),
          {
            concurrency: 1,
          },
        );

        const held = Array.map([first, unchanged, ...later], ({ blocked }) => {
          return String.isNonEmpty(blocked);
        });

        assert.deepStrictEqual(held, [true, false, true, true, false]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'what a held subagent left behind still holds the main agent',
    () => {
      return Effect.gen(function* () {
        const project = yield* projectOfSubagent(HOLDING_BUILDERS);
        yield* subagentEnd(project);
        yield* subagentEnd(project);

        const main = yield* lintStop(project);

        assert.include(main.blocked, 'src/app.ts:1:bad();');
        assert.notInclude(main.blocked, 'give your whole report again');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the commits a subagent is judged by start where it started, not where its session did',
    () => {
      return Effect.gen(function* () {
        const project = yield* untouchedLintProject(HOLDING_BUILDERS);

        yield* writeFiles(project.root, {
          'src/before.ts': 'bad();\n',
        });
        yield* commitAll(project.root, "the session's work", '2026-02-02T10:00:00Z');

        yield* writeFiles(project.bin, {
          'agent-1.jsonl': '{"type":"user","timestamp":"2026-02-03T00:00:00.000Z"}\n',
        });
        yield* writeFiles(project.root, {
          'src/after.ts': 'good();\n',
        });
        yield* commitAll(project.root, "the subagent's work", '2026-02-04T10:00:00Z');
        yield* recordTouch(subagentStopIn(project.root, project.bin, 'builder'), project.root);

        const { blocked, calls } = yield* subagentEnd(project);

        assert.strictEqual(blocked, '');
        assert.deepStrictEqual(calls, [`first in ${project.root}: [src/after.ts]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a subagent that worked in a worktree of its own is judged there, though its session runs in the main checkout',
    () => {
      return Effect.gen(function* () {
        const project = yield* untouchedLintProject(HOLDING_BUILDERS);
        const beside = yield* temporaryDirectory();
        const worktree = `${beside}/worktree`;
        yield* git(project.root, ['worktree', 'add', '--quiet', '--detach', worktree]);
        yield* git(worktree, ['checkout', '--quiet', '-b', 'subagent']);

        yield* writeFiles(project.root, {
          'src/main.ts': 'bad();\n',
        });
        yield* writeFiles(worktree, {
          'src/app.ts': 'bad();\n',
        });

        const end = subagentStopIn(worktree, project.bin, 'builder');

        yield* recordTouch(end, worktree).pipe(
          withEnvironment({
            CLAUDE_PROJECT_DIR: project.root,
          }),
        );

        const { blocked, calls } = yield* lintAnswerTo(project, end);

        assert.include(blocked, 'src/app.ts:1:bad();');
        assert.deepStrictEqual(calls, [`first in ${worktree}: [src/app.ts]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a subagent that ends in another repository is let go, whatever it changed there and the project shows',
    () => {
      return Effect.gen(function* () {
        const project = yield* untouchedLintProject(HOLDING_BUILDERS);
        const other = yield* clonedRepository('other');

        yield* writeFiles(project.root, {
          'src/app.ts': 'bad();\n',
        });

        const end = subagentStopIn(other.root, project.bin, 'builder');

        yield* recordTouch(end, other.root).pipe(
          withEnvironment({
            CLAUDE_PROJECT_DIR: project.root,
          }),
        );

        const { blocked, calls } = yield* lintAnswerTo(project, end);

        assert.deepStrictEqual([blocked, calls], ['', []]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a subagent that changed nothing in the working copy it ends in is let go: one that only read, and one that wrote in another working copy',
    () => {
      return Effect.gen(function* () {
        const project = yield* untouchedLintProject(HOLDING_BUILDERS);
        const beside = yield* temporaryDirectory();
        const worktree = `${beside}/worktree`;
        yield* git(project.root, ['worktree', 'add', '--quiet', '-b', 'other', worktree]);

        yield* writeFiles(project.root, {
          'src/app.ts': 'bad();\n',
        });
        const reader = yield* subagentEnd(project);

        yield* recordTouch(subagentStopIn(project.root, project.bin, 'builder'), worktree);
        const elsewhere = yield* subagentEnd(project);

        assert.deepStrictEqual([reader.blocked, elsewhere.blocked, elsewhere.calls], ['', '', []]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
