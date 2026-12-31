import { assert, layer } from '@effect/vitest';
import { BY_GITHUB, git } from '@microeinhundert/git/testing';
import { Effect } from 'effect';

import { checkDocs } from '#src/features/public-surface/lib/docs-check.ts';
import { changedRepository, checkPullRequest, commitChanges, commitOnGitHub, docsCheckServices, surface } from '#tests/helpers/surface-repositories.ts';

/**
 * The line that says why no doc changes.
 */
const REASON = 'No docs change: every help text stays the same.';

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(docsCheckServices, {
  excludeTestServices: true,
})('The reason the docs check accepts', (it) => {
  it.effect('passes a change of several projects where a commit of the branch says why no doc changes', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['switch', '--quiet', '--create', 'topic']);

      yield* commitChanges(
        root,
        {
          'projects/gears/packages/gears/src/app/gears.ts': surface('changed'),
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
        },
        `Change both\n\n${REASON}`,
      );

      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Go on']);

      yield* checkDocs(root, 'main');
    });
  });

  it.effect('takes no reason from a commit the branch did not make: one before the base, or one of main merged in', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', `Before\n\n${REASON}`]);
      yield* git(root, ['branch', 'start']);
      yield* git(root, ['switch', '--quiet', '--create', 'topic']);

      yield* commitChanges(
        root,
        {
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
        },
        'Change the widgets',
      );

      yield* git(root, ['switch', '--quiet', 'main']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', `Beside (#12)\n\n${REASON}`], BY_GITHUB);
      yield* git(root, ['switch', '--quiet', 'topic']);
      yield* git(root, ['merge', '--quiet', '--no-edit', 'main']);

      const refusal = yield* Effect.flip(checkDocs(root, 'start'));

      assert.strictEqual(refusal._tag, 'DocsBehind');
    });
  });

  it.effect('takes the reason of a branch merged in here with its changes', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['branch', 'start']);
      yield* git(root, ['switch', '--quiet', '--create', 'agent']);

      yield* commitChanges(
        root,
        {
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
        },
        `Change the widgets\n\n${REASON}`,
      );

      yield* git(root, ['switch', '--quiet', 'main']);
      yield* git(root, ['merge', '--quiet', '--no-ff', '--no-edit', 'agent']);

      yield* checkDocs(root, 'start');
    });
  });

  it.effect('takes no reason from a pull request of another that GitHub merged', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['branch', 'start']);

      yield* commitOnGitHub(
        root,
        {
          'projects/gears/packages/gears/src/app/gears.ts': surface('merged'),
        },
        `Change the gears (#12)\n\n${REASON}`,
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

  it.effect('passes where the description of the pull request says why no doc changes', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({
        'description.md': `Files move.\r\n\r\n${REASON}\r\n`,
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
      });

      yield* checkPullRequest(root);
    });
  });

  it.effect('reads the description alone where there is one, however empty, and not the commits', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({});
      yield* git(root, ['switch', '--quiet', '--create', 'topic']);

      yield* commitChanges(
        root,
        {
          'description.md': '',
          'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
        },
        `Change the widgets\n\n${REASON}`,
      );

      const refusal = yield* Effect.flip(checkPullRequest(root));

      assert.strictEqual(refusal._tag, 'DocsBehind');
    });
  });

  it.effect('fails otherwise than with a refusal for a description that is not there', () => {
    return Effect.gen(function* () {
      const root = yield* changedRepository({
        'projects/widgets/packages/widgets/src/app/widgets.ts': surface('changed'),
      });

      const failure = yield* Effect.flip(checkPullRequest(root));

      assert.strictEqual(failure._tag, 'PlatformError');
    });
  });
});
