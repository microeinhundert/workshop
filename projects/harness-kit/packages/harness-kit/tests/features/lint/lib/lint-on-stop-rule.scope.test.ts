import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop, untouchedLintProject } from '#tests/helpers/lint-project.ts';
import { CATALOG } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The options of a linter that takes every TypeScript file of the folder it runs in.
 */
const OPTIONS = {
  linters: [
    {
      glob: '**/*.ts',
      run: ['first', '{files}'],
    },
  ],
};

/**
 * A changed file in a folder of its own, which holds a manifest and a marker.
 */
const CHANGED = {
  'app/marker.json': '{}\n',
  'app/package.json': '{ "name": "app" }\n',
  'app/src/form.ts': 'fine\n',
};

/**
 * The linter calls of a stop of a session that touched the repository, started in the folder `app`, whose entry has the
 * given fields.
 */
const callsScopedBy = Effect.fnUntraced(function* (fields: Parameters<typeof lintConfig>[1]) {
  const project = yield* lintProject(lintConfig(OPTIONS, fields));

  yield* writeFiles(project.root, CHANGED);

  const outcome = yield* lintStop(project, 'app');

  return {
    calls: outcome.calls,
    root: project.root,
  };
});

/**
 * The linter calls of a stop in a repository the catalog lists as an `app`, whose entry is limited to the given kind.
 */
const callsForKind = Effect.fnUntraced(function* (projectKind: string) {
  const project = yield* lintProject({
    ...lintConfig(OPTIONS, {
      projectKind,
    }),
    projects: {
      identity: {
        explicit: 'api',
      },
      source: {
        catalog: CATALOG,
      },
    },
  });

  yield* writeFiles(project.root, {
    'form.ts': 'fine\n',
  });

  const outcome = yield* lintStop(project);

  return outcome.calls.length;
});

/**
 * How many linters ran at a stop of a session with no Touch under the given `when`, first in a clean working copy,
 * then with a changed file no linter takes, then with one it takes.
 */
const runsWithoutTouch = Effect.fnUntraced(function* (when: string) {
  const project = yield* untouchedLintProject(
    lintConfig({
      ...OPTIONS,
      when,
    }),
  );

  const clean = yield* lintStop(project);

  yield* writeFiles(project.root, {
    'docs/guide.md': 'text\n',
  });
  const outside = yield* lintStop(project);

  yield* writeFiles(project.root, {
    'form.ts': 'fine\n',
  });
  const taken = yield* lintStop(project);

  return [clean.calls.length, outside.calls.length, taken.calls.length];
});

layer(SESSION_STATE_LAYER)('where and when lint-on-stop runs', (it) => {
  it.effect(
    '`stack` and `whenFile` put it to work in the nearest folder with the marker, its files relative to that folder, and no folder with one turns it off',
    () => {
      return Effect.gen(function* () {
        const stack = yield* callsScopedBy({
          stack: 'node',
        });

        const marked = yield* callsScopedBy({
          whenFile: 'marker.json',
        });

        const elsewhere = yield* callsScopedBy({
          whenFile: 'missing.json',
        });

        const everywhere = yield* callsScopedBy({});

        assert.deepStrictEqual(stack.calls, [`first in ${stack.root}/app: [src/form.ts]`]);
        assert.deepStrictEqual(marked.calls, [`first in ${marked.root}/app: [src/form.ts]`]);
        assert.deepStrictEqual(elsewhere.calls, []);
        assert.deepStrictEqual(everywhere.calls, [`first in ${everywhere.root}: [app/src/form.ts]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    '`projectKind` limits it to the repositories of that kind',
    () => {
      return Effect.gen(function* () {
        const app = yield* callsForKind('app');
        const tool = yield* callsForKind('tool');

        assert.deepStrictEqual([app, tool], [1, 0]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    '`when` runs it in a session with no Touch: never (`touched`), or when a file a linter takes changed (`changed`, `always`)',
    () => {
      return Effect.gen(function* () {
        const touched = yield* runsWithoutTouch('touched');
        const changed = yield* runsWithoutTouch('changed');
        const always = yield* runsWithoutTouch('always');

        assert.deepStrictEqual(touched, [0, 0, 0]);
        assert.deepStrictEqual(changed, [0, 0, 1]);
        assert.deepStrictEqual(always, [0, 0, 1]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
