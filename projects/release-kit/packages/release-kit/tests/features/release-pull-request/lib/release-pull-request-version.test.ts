import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option } from 'effect';

import { versionReleasePullRequest } from '#src/features/release-pull-request/lib/release-pull-request-version.ts';
import { existing } from '#tests/helpers/changesets-repository.ts';
import { inJob, twoProjects } from '#tests/helpers/two-projects.ts';

layer(NodeServices.layer)('Release pull request version', (it) => {
  it.effect("versions only the Project's own changesets, deleting every empty one, and describes the pull request", () => {
    return Effect.gen(function* () {
      const files = yield* twoProjects();

      const versioned = yield* inJob(versionReleasePullRequest(files.widgets));

      const widgets = yield* readJson(files.root, 'packages/widgets/package.json');
      const gadgets = yield* readJson(files.root, 'packages/gadgets/package.json');
      const changesets = yield* existing(files.root, ['.changeset/brave-cats.md', '.changeset/calm-dogs.md', '.changeset/quiet-owls.md']);
      const pullRequest = Option.getOrThrow(versioned);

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

      const versioned = yield* inJob(versionReleasePullRequest(files.widgets));

      const changesets = yield* existing(files.root, ['.changeset/brave-cats.md', '.changeset/quiet-owls.md']);

      assert.isTrue(Option.isNone(versioned));
      assert.deepStrictEqual(changesets, [true, true]);
    });
  });
});
