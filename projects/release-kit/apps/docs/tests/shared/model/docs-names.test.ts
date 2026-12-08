import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { releaseKitReference } from '#src/shared/lib/generated-pages.ts';
import { unknownDocsNames } from '#src/shared/model/docs-names.ts';

layer(NodeServices.layer)('unknownDocsNames', (it) => {
  it.effect('finds nothing wrong in a page that names only commands, flags and configuration keys that exist', () => {
    return Effect.gen(function* () {
      const reference = yield* releaseKitReference;

      const page = Array.join(
        [
          'Run `npx release-kit status --config release.config.ts` and `release-kit check --base main --root packages`.',
          '`release-kit job build --config release.config.ts --out artifacts` runs in the workflow.',
          '`release-kit 1.2.0 runs under the reusable workflow of release-kit 1.3.0.` is a message.',
          'Set `lanes.prod.approval`, `lanes.<lane>.after`, `targets[].distTags`, `targets[].outputDirectory`, `verify.workflow` and `github.latest`; the `prerelease` key and the `includeDependents` key.',
          '```console\n$ npx release-kit approve --config release.config.ts @acme/widgets@1.4.0\n```',
        ],
        '\n\n',
      );

      assert.deepStrictEqual(unknownDocsNames(reference, page), []);
    });
  });

  it.effect('names every command, flag and configuration key a page gives that does not exist', () => {
    return Effect.gen(function* () {
      const reference = yield* releaseKitReference;

      const page = Array.join(
        ['Run `release-kit publish` and `release-kit status --json`.', '```sh\nnpx release-kit job teardown --config release.config.ts\n```', 'Set `lanes.prod.reviewers`, `targets[].registry` and `verify.workflows`; the `channel` key.'],
        '\n\n',
      );

      assert.sameMembers(
        [...unknownDocsNames(reference, page)],
        [
          'release-kit has no command publish',
          'release-kit status has no flag --json',
          'release-kit job has no command teardown',
          'no configuration key lanes.prod.reviewers',
          'no configuration key targets[].registry',
          'no configuration key verify.workflows',
          'no configuration key channel',
        ],
      );
    });
  });
});
