import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Option, Path, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { versionReleasePullRequest } from '#src/features/release-pull-request/lib/release-pull-request-version.ts';
import { existing } from '#tests/helpers/changesets-repository.ts';
import { makeWorld, RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { EARLIER_COMMIT, widgetsRelease } from '#tests/helpers/follow-on-scenario.ts';
import { inJobOver, projectConfig, twoProjects } from '#tests/helpers/two-projects.ts';

/**
 * gadgets, following widgets, which it ships with; both tagged `<package>@<version>`, as a target without `tag` is.
 */
const GADGETS_FOLLOWING: ReleaseConfigInput = {
  ...projectConfig('gadgets', '@acme/gadgets'),
  targets: [
    {
      follows: ['@acme/widgets'],
      kind: 'npm',
      workspace: '@acme/gadgets',
    },
  ],
};

/**
 * A world whose default branch's history holds gadgets' last release tag, then a published release of widgets 1.0.1.
 */
const followedWorld = () => {
  return makeWorld((empty) => {
    return widgetsRelease(
      '@acme/widgets@1.0.1',
      RELEASED_COMMIT,
    )(
      Struct.assign(empty, {
        history: [EARLIER_COMMIT, RELEASED_COMMIT],
        tags: {
          '@acme/gadgets@2.0.0': EARLIER_COMMIT,
        },
      }),
    );
  });
};

layer(NodeServices.layer)('Release pull request version', (it) => {
  it.effect("versions only the Project's own changesets, deleting every empty one, and describes the pull request", () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects();
      const world = yield* makeWorld();

      const versioned = yield* inJobOver(world)(versionReleasePullRequest(files.widgets));

      const widgets = yield* readJson(files.root, 'packages/widgets/package.json');
      const gadgets = yield* readJson(files.root, 'packages/gadgets/package.json');
      const changesets = yield* existing(files.root, ['.changeset/brave-cats.md', '.changeset/calm-dogs.md', '.changeset/quiet-owls.md']);
      const pullRequest = Option.getOrThrow(versioned.pullRequest);

      assert.deepStrictEqual([pullRequest.branch, pullRequest.title], ['changeset-release/widgets', 'Release widgets: @acme/widgets 1.1.0']);
      assert.include(pullRequest.body, '## @acme/widgets 1.1.0\n\n### Minor Changes');
      assert.deepInclude(widgets, {
        version: '1.1.0',
      });
      assert.deepInclude(gadgets, {
        version: '2.0.0',
      });
      assert.deepStrictEqual(changesets, [false, true, false]);
    });
  });

  it.effect('opens no release pull request for a Project whose only pending changesets are empty, writing nothing', () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects({
        '.changeset/brave-cats.md': '---\n---\n\nNothing either.\n',
      });

      const world = yield* makeWorld();

      const versioned = yield* inJobOver(world)(versionReleasePullRequest(files.widgets));

      const changesets = yield* existing(files.root, ['.changeset/brave-cats.md', '.changeset/quiet-owls.md']);

      assert.isTrue(Option.isNone(versioned.pullRequest));
      assert.deepStrictEqual(changesets, [true, true]);
    });
  });

  it.effect('versions a follow-on through Changesets after the hand-written changesets, writing no changeset file for it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const files = yield* twoProjects({}, [projectConfig('widgets', '@acme/widgets'), GADGETS_FOLLOWING]);
      const world = yield* followedWorld();

      const versioned = yield* inJobOver(world)(versionReleasePullRequest(files.gadgets));

      const changelog = yield* fileSystem.readFileString(path.join(files.root, 'packages/gadgets/CHANGELOG.md')).pipe(Effect.orDie);
      const left = yield* fileSystem.readDirectory(path.join(files.root, '.changeset')).pipe(Effect.orDie);
      const pullRequest = Option.getOrThrow(versioned.pullRequest);

      assert.strictEqual(pullRequest.title, 'Release gadgets: @acme/gadgets 2.0.1');
      assert.match(changelog, /## 2\.0\.1\n\n### Patch Changes\n\n- [0-9a-f]{7}: Gadgets click\.\n- Follows \[`@acme\/widgets` 1\.0\.1\]\(https:\/\/github\.com\/acme\/widgets\/releases\/tag\/%40acme%2Fwidgets%401\.0\.1\)\./u);
      assert.sameMembers(left, ['README.md', 'brave-cats.md', 'config.json']);
    });
  });
});
