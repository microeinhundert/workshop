import { assert, layer } from '@effect/vitest';
import { BY_GITHUB, git } from '@microeinhundert/git/testing';
import { Effect } from 'effect';

import { checkDocs } from '#src/features/public-surface/lib/docs-check.ts';
import { changedRepository, checkPullRequest, commitChanges, commitOnGitHub, docsCheckServices, surface } from '#tests/helpers/surface-repositories.ts';

/**
 * The subject of a pull request GitHub squashed.
 */
const SQUASHED = 'Change the widgets (#12)';

/**
 * A module of the public surface whose first and last line two changes can each have for their own.
 */
const longSurface = (first: string, last: string) => {
  return `${surface(first)}\n// Kept.\n\n// Kept.\n\n// Kept.\n\nexport const LAST = '${last}';\n`;
};

/**
 * A repository on the branch of a spec, `spec`, which left `main` at `start`: another ticket's pull request was
 * squashed into the branch, one into `main`, each changing its own end of one module, and `main` was merged in.
 */
const specRepository = Effect.fnUntraced(function* () {
  const root = yield* changedRepository({});

  yield* commitChanges(
    root,
    {
      'projects/widgets/packages/widgets/src/app/widgets.ts': longSurface('start', 'start'),
    },
    'Lengthen the widgets',
  );

  yield* git(root, ['branch', 'start']);
  yield* git(root, ['switch', '--quiet', '--create', 'spec']);

  yield* commitOnGitHub(
    root,
    {
      'projects/widgets/packages/widgets/src/app/widgets.ts': longSurface('another ticket', 'start'),
    },
    SQUASHED,
  );

  yield* git(root, ['switch', '--quiet', 'main']);

  yield* commitOnGitHub(
    root,
    {
      'projects/widgets/packages/widgets/src/app/widgets.ts': longSurface('start', 'on main'),
    },
    SQUASHED,
  );

  yield* git(root, ['switch', '--quiet', 'spec']);
  yield* git(root, ['merge', '--quiet', '--no-edit', 'main']);

  return root;
});

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(docsCheckServices, {
  excludeTestServices: true,
})('The changes the docs check counts', (it) => {
  it.effect('passes a session that only took in a pull request squashed into main since it started', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['branch', 'start']);

      yield* commitOnGitHub(
        root,
        {
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('merged'),
        },
        SQUASHED,
      );

      yield* checkDocs(root, 'start');
    });
  });

  it.effect('passes a session that only took in a pull request merged with its commits', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['branch', 'start']);
      yield* git(root, ['switch', '--quiet', '--create', 'another']);

      yield* commitChanges(
        root,
        {
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('merged'),
        },
        'Change the widgets',
      );

      yield* git(root, ['switch', '--quiet', 'main']);
      yield* git(root, ['merge', '--quiet', '--no-ff', '--message', 'Merge pull request #12', 'another'], BY_GITHUB);

      yield* checkDocs(root, 'start');
    });
  });

  it.effect('passes the branch of a spec with the pull requests of other tickets, once main was merged in here', () => {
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

      yield* commitOnGitHub(
        root,
        {
          'projects/widgets/apps/docs/content/docs/index.mdx': '# Widgets, merged\n',
        },
        SQUASHED,
      );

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

  it.effect('takes a page changed on GitHub’s site for the docs of what the session changed', () => {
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

      yield* commitOnGitHub(
        root,
        {
          'projects/widgets/apps/docs/content/docs/index.mdx': '# Widgets, as suggested\n',
        },
        'Apply suggestion from code review',
      );

      yield* checkDocs(root, 'main');
    });
  });

  it.effect('passes a session that goes on after its own pull request, with the reason in the commits it was squashed from', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['branch', 'start']);
      yield* git(root, ['switch', '--quiet', '--create', 'before']);

      yield* commitChanges(
        root,
        {
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
        },
        'Change the widgets\n\nNo docs change: every help text stays the same.',
      );

      yield* git(root, ['switch', '--quiet', 'main']);

      yield* commitOnGitHub(
        root,
        {
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
        },
        SQUASHED,
      );

      yield* git(root, ['switch', '--quiet', '--create', 'after']);
      yield* git(root, ['merge', '--quiet', '--strategy', 'ours', '--no-edit', 'before']);

      yield* checkDocs(root, 'start');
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

  it.effect('counts all a pull request brings in CI, the pull requests of a spec’s tickets included', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['switch', '--quiet', '--create', 'spec']);

      yield* commitOnGitHub(
        root,
        {
          'description.md': 'The spec is done.\n',
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('another ticket'),
        },
        SQUASHED,
      );

      const refusal = yield* Effect.flip(checkPullRequest(root));

      assert.strictEqual(refusal._tag, 'DocsBehind');
    });
  });
});
