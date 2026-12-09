import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Path, pipe, String } from 'effect';

import { otherConfigs } from '#src/features/plan/lib/repository-projects.ts';
import { repositoryWorkspaces } from '#src/features/workspaces/api/workspace-manifests.ts';
import { followingRepository } from '#tests/helpers/follow-on-scenario.ts';

layer(NodeServices.layer)("The repository's other Projects", (it) => {
  it.effect.each<{
    readonly form: string;
    readonly title: string;
  }>([
    {
      form: 'packages/widgets/release.config.ts',
      title: 'normalized',
    },
    {
      form: 'packages/widgets/./release.config.ts',
      title: 'with a `.` segment',
    },
    {
      form: 'packages/gadgets/../widgets/release.config.ts',
      title: 'through a sibling folder',
    },
  ])('leaves out the Project whose own file is named $title', ({ form }) => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const files = yield* followingRepository('1.3.0');
      const { root, workspaces } = yield* repositoryWorkspaces(files.widgets);

      const { broken, loaded } = yield* otherConfigs(root, workspaces, pipe(root, String.concat(path.sep), String.concat(form)));

      assert.deepStrictEqual(broken, []);
      assert.deepStrictEqual(
        Array.map(loaded, ({ config }) => {
          return config.name;
        }),
        ['gadgets'],
      );
    });
  });
});
