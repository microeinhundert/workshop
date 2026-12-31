import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { Effect } from 'effect';

import { checkDocs } from '#src/features/public-surface/lib/docs-check.ts';
import { changedRepository, checkPullRequest, commitChanges, docsCheckServices, mergePullRequest, surface } from '#tests/helpers/surface-repositories.ts';

/**
 * A repository on the branch of a spec, `spec`, which left `main` at its first commit: another ticket's pull request
 * was merged into the branch, one was merged into `main`, and `main` was merged into the branch.
 */
const specRepository = Effect.fnUntraced(function* () {
  const root = yield* changedRepository({});
  yield* git(root, ['branch', 'start']);
  yield* git(root, ['switch', '--quiet', '--create', 'spec']);

  yield* mergePullRequest(root, {
    'projects/widgets/packages/widgets/src/app/widgets.ts': surface('another ticket'),
  });

  yield* git(root, ['switch', '--quiet', 'main']);

  yield* mergePullRequest(root, {
    'projects/widgets/packages/widgets/src/app/added.ts': surface('on main'),
  });

  yield* git(root, ['switch', '--quiet', 'spec']);
  yield* git(root, ['merge', '--quiet', '--no-edit', 'main']);

  return root;
});

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(docsCheckServices, {
  excludeTestServices: true,
})('The changes the docs check counts', (it) => {
  it.effect('passes a session that only took in what pull requests brought to main since it started', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['branch', 'start']);

      yield* mergePullRequest(root, {
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('merged'),
      });

      yield* checkDocs(root, 'start');
    });
  });

  it.effect('passes the branch of a spec with the pull requests of other tickets and main merged in', () => {
    return Effect.gen(function* () {
      const root = yield* specRepository();

      yield* checkDocs(root, 'start');
      yield* checkDocs(root, 'main');
    });
  });

  it.effect('names on such a branch only what the session changed itself, committed or not', () => {
    return Effect.gen(function* () {
      const root = yield* specRepository();

      yield* commitChanges(
        root,
        {
          'projects/gears/packages/gears/src/app/gears.ts': surface('committed'),
        },
        'Change the gears',
      );

      const committed = yield* Effect.flip(checkDocs(root, 'start'));

      yield* git(root, ['reset', '--quiet', '--soft', 'HEAD~1']);

      const uncommitted = yield* Effect.flip(checkDocs(root, 'start'));

      assert.strictEqual(committed._tag, 'DocsBehind');
      assert.include(committed.message, 'projects/gears/packages/gears/src/app/gears.ts');
      assert.notInclude(committed.message, 'widgets');
      assert.strictEqual(uncommitted.message, committed.message);
    });
  });

  it.effect('takes no page a pull request of another changed for the docs of what the session changed', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['branch', 'start']);

      yield* mergePullRequest(root, {
        'projects/widgets/apps/docs/content/docs/index.mdx': '# Widgets, merged\n',
      });

      yield* commitChanges(
        root,
        {
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
        },
        'Change the widgets',
      );

      const refusal = yield* Effect.flip(checkDocs(root, 'start'));

      assert.strictEqual(refusal._tag, 'DocsBehind');
    });
  });

  it.effect('passes a change the session committed and took back', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['switch', '--quiet', '--create', 'topic']);

      yield* commitChanges(
        root,
        {
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
        },
        'Change the widgets',
      );

      yield* git(root, ['revert', '--no-edit', 'HEAD']);

      yield* checkDocs(root, 'main');
    });
  });

  it.effect('counts all a pull request brings in CI, whoever committed it', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['switch', '--quiet', '--create', 'topic']);

      yield* mergePullRequest(root, {
        'description.md': 'The spec is done.\n',
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('another ticket'),
      });

      const refusal = yield* Effect.flip(checkPullRequest(root));

      assert.strictEqual(refusal._tag, 'DocsBehind');
    });
  });
});
