import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigProvider, Effect } from 'effect';

import { attachAsset } from '#src/features/steps/lib/github-release-step.ts';
import { AssetAlreadyExists } from '#src/shared/model/github-failures.ts';
import type { GitHubRelease } from '#src/shared/model/github-records.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The draft a file is attached to.
 */
const DRAFT: GitHubRelease = {
  assets: [],
  body: '',
  draft: true,
  id: 7,
  name: 'widgets@1.3.0',
  prerelease: false,
  tag: 'widgets@1.3.0',
};

/**
 * What a draft without the file, whose name GitHub refuses all the same, has whoever attaches it do.
 */
const NOT_WHOLE = 'Check the assets of the GitHub Release of widgets@1.3.0 and who else uploads to it, delete widgets.dmg there if it is not whole, and';

layer(NodeServices.layer)('What to do where a file could not be attached', (it) => {
  it.effect.each<{
    readonly actions: string;
    readonly fix: string;
    readonly found: readonly GitHubRelease[];
    readonly title: string;
  }>([
    {
      actions: 'true',
      fix: 'Rerun the job, which drafts the GitHub Release again; check who deleted it.',
      found: [],
      title: 'a job whose draft was deleted meanwhile',
    },
    {
      actions: '',
      fix: 'Check who deleted it. Rerun the run that made its tag, which drafts it again, then run the command again. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
      found: [],
      title: 'a person whose draft was deleted meanwhile',
    },
    {
      actions: 'true',
      fix: `${NOT_WHOLE} rerun the job.`,
      found: [DRAFT],
      title: 'a job whose file GitHub refuses twice',
    },
    {
      actions: '',
      fix: `${NOT_WHOLE} run the command again.`,
      found: [DRAFT],
      title: 'a person whose file GitHub refuses twice',
    },
  ])('is worded for $title', ({ actions, fix, found }) => {
    return Effect.gen(function* () {
      const world = yield* makeWorld();

      const upload = {
        file: '/built/widgets.dmg',
        name: 'widgets.dmg',
      };

      const failure = yield* attachAsset(DRAFT, upload).pipe(
        inWorld(world, 'run-1', {
          github: {
            releases: () => {
              return Effect.succeed(found);
            },
            uploadAsset: () => {
              return Effect.failSync(() => {
                return AssetAlreadyExists.make({
                  asset: upload.name,
                });
              });
            },
          },
        }),
        Effect.catchTag('GitHubRequestFailed', Effect.die),
        Effect.flip,
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({
            env: {
              GITHUB_ACTIONS: actions,
            },
          }),
        ),
      );

      assert.strictEqual(failure.fix, fix);
    });
  });
});
