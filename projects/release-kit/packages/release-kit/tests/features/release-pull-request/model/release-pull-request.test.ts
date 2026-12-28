import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Option, String } from 'effect';

import { HAND_WRITTEN, releasePullRequest } from '#src/features/release-pull-request/model/release-pull-request.ts';
import type { VersionedRelease } from '#src/shared/model/changeset.ts';

/**
 * widgets' npm package, versioned from 1.0.0 to 1.1.0.
 */
const WIDGETS: VersionedRelease = {
  changelog: '### Minor Changes\n\n- 1a2b3c4: Widgets spin.',
  folder: 'packages/widgets',
  name: '@acme/widgets',
  newVersion: '1.1.0',
  oldVersion: '1.0.0',
  type: 'minor',
};

/**
 * widgets' docs site, versioned from 0.2.0 to 0.2.1.
 */
const SITE: VersionedRelease = {
  changelog: '### Patch Changes\n\n- 5d6e7f8: Fix a link.',
  folder: 'apps/site',
  name: '@acme/widgets-site',
  newVersion: '0.2.1',
  oldVersion: '0.2.0',
  type: 'patch',
};

describe('Release pull request', () => {
  it("opens on `changeset-release/<name>`, titled after the Project and the versions, described by each release's changelog entry", () => {
    const pullRequest = releasePullRequest('widgets', HAND_WRITTEN, [WIDGETS, SITE]);

    assert.deepStrictEqual(pullRequest, {
      body: unindent`
        Merging this pull request releases widgets: the versions and changelog entries below. release-kit rewrites it from the default branch on every run while widgets has pending changesets.

        ## @acme/widgets 1.1.0

        ### Minor Changes

        - 1a2b3c4: Widgets spin.

        ## @acme/widgets-site 0.2.1

        ### Patch Changes

        - 5d6e7f8: Fix a link.
      `,
      branch: 'changeset-release/widgets',
      title: 'chore(release): widgets: @acme/widgets 1.1.0, @acme/widgets-site 0.2.1',
    });
  });

  it("names a prerelease train's tag in its title", () => {
    const train = {
      ...HAND_WRITTEN,
      prerelease: Option.some('next'),
    };

    const pullRequest = releasePullRequest('widgets', train, [
      {
        ...WIDGETS,
        newVersion: '1.1.0-next.0',
      },
    ]);

    assert.strictEqual(pullRequest.title, 'chore(release): widgets (next): @acme/widgets 1.1.0-next.0');
  });

  it('says in its title and body when it holds only follow-on releases, so that merging it ships nothing hand-written', () => {
    const pullRequest = releasePullRequest(
      'widgets',
      {
        followOnOnly: true,
        prerelease: Option.some('next'),
      },
      [
        {
          ...SITE,
          changelog: '### Patch Changes\n\n- Follows [`@acme/core` 2.0.0](https://github.com/acme/widgets/releases/tag/core%402.0.0).',
          newVersion: '0.2.1-next.0',
        },
      ],
    );

    assert.strictEqual(pullRequest.title, 'chore(release): widgets (next, follow-on only): @acme/widgets-site 0.2.1-next.0');
    assert.isTrue(String.startsWith(pullRequest.body, 'Merging this pull request releases widgets with follow-on releases only:'));
    assert.include(pullRequest.body, 'no hand-written changeset');
  });

  it('says so for a release without a changelog entry', () => {
    const pullRequest = releasePullRequest('widgets', HAND_WRITTEN, [
      {
        ...WIDGETS,
        changelog: '',
      },
    ]);

    assert.include(pullRequest.body, '## @acme/widgets 1.1.0\n\nNo changelog entry.');
  });
});
