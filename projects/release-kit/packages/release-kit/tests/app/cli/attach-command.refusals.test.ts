import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Option, Ref, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import type { DeploymentStatus } from '#src/shared/model/github-records.ts';
import { failureTag, refusalText } from '#tests/helpers/approval-scenario.ts';
import { attach, attachedNames, HANDMADE_NAME, HANDMADE_VERSION, handmadeProject, waitingProject, withChanges } from '#tests/helpers/attach-scenario.ts';
import type { World } from '#tests/helpers/fake-world.ts';
import { FILES_CONFIG } from '#tests/helpers/observed-files.ts';
import { PERSON_CONFIG } from '#tests/helpers/person-files.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * A state in which `attach` refuses: what of the waiting world differs, what the command is given, and what it says.
 */
interface RefusalRow {
  readonly args?: readonly string[];
  readonly change?: (state: World) => World;
  readonly config?: ReleaseConfigInput;
  readonly reference?: string;
  readonly text: string;
  readonly title: string;
}

/**
 * The commands that check the version's tag out.
 */
const CHECK_OUT = "Check the release's tag out with `git fetch origin tag widgets@1.3.0 && git switch --detach widgets@1.3.0`, build the files there, then run the command again.";

/**
 * A commit that is not the released one.
 */
const ANOTHER_COMMIT = 'beef0000000000000000000000000000000000aa';

/**
 * The step that undoes a changed checkout.
 */
const CLEAN_UP = 'Undo the changes and remove the untracked files, or have git ignore what a build writes in the next version, then build again and run the command again. A fresh checkout of the tag (`git worktree add`) has none.';

/**
 * The status that gives a version up.
 */
const REJECTED: DeploymentStatus = {
  description: REJECTION_MARKER,
  state: 'failure',
};

layer(SCENARIO_SERVICES)('What release-kit attach refuses', (it) => {
  it.effect.each<RefusalRow>([
    {
      reference: '@acme/gadgets@2.0.0',
      text: 'widgets has no files target `@acme/gadgets`.\nName a version of @acme/widgets, as <package>@<version>.',
      title: 'a package the Project releases no files of',
    },
    {
      reference: '@acme/widgets@1.4.0',
      text: "This checkout has @acme/widgets at 1.3.0, not at 1.4.0, so what is built here is not that version.\nCheck the release's tag out with `git fetch origin tag widgets@1.4.0 && git switch --detach widgets@1.4.0`, build the files there, then run the command again.",
      title: 'a version the checkout is not at',
    },
    {
      args: ['--file', 'schema.json'],
      text: `@acme/widgets 1.3.0 has no file named schema.json that a person attaches.\nName one of ${HANDMADE_NAME} with \`--file\`, or leave \`--file\` out to attach every one that is missing.`,
      title: 'a file the workflow attaches',
    },
    {
      config: FILES_CONFIG,
      text: '@acme/widgets 1.3.0 has no file a person attaches; the release workflow builds and attaches them all.\nLeave the files to the release workflow: where one is missing, rerun its run. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
      title: 'a version without a file of a person',
    },
    {
      change: (state) => {
        return Struct.assign(state, {
          releases: [],
          tags: {},
        });
      },
      text: 'GitHub has no tag widgets@1.3.0, so @acme/widgets 1.3.0 is not released yet and has no draft to attach to.\nWait for the run that releases it, or run the release workflow by hand on the default branch; once the tag is there, run the command again.',
      title: 'a version no run tagged',
    },
    {
      change: (state) => {
        return Struct.assign(state, {
          deployments: Array.map(state.deployments, (deployment) => {
            return Struct.assign(deployment, {
              statuses: [REJECTED],
            });
          }),
        });
      },
      text: '@acme/widgets 1.3.0 was rejected, so it is never published and takes no files.\nRelease a new version, and attach the files to that one.',
      title: 'a rejected version',
    },
    {
      change: (state) => {
        return Struct.assign(state, {
          releases: [],
        });
      },
      text: 'The token sees no GitHub Release on widgets@1.3.0, draft or published, so there is nothing to attach the files of @acme/widgets 1.3.0 to.\nUse the token of an account that may push to the repository, since GitHub shows drafts to nobody else. Where the draft was deleted, rerun the run that tagged widgets@1.3.0, which drafts it again. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible. Then run the command again.',
      title: 'a version whose draft the token does not see',
    },
    {
      change: (state) => {
        return Struct.assign(state, {
          releases: Array.flatMap(state.releases, (release) => {
            return [
              release,
              Struct.assign(release, {
                id: release.id + 50,
              }),
            ];
          }),
        });
      },
      text: 'The tag widgets@1.3.0 has 2 GitHub Releases, but a release has one, so release-kit cannot tell which one takes the files.\nDelete the extra GitHub Releases on widgets@1.3.0, keeping the draft the release workflow made, then run the command again.',
      title: 'a tag with two drafts',
    },
    {
      change: (state) => {
        return Struct.assign(state, {
          releases: Array.map(state.releases, (release) => {
            return Struct.assign(release, {
              draft: false,
            });
          }),
        });
      },
      text: `The GitHub Release on widgets@1.3.0 was published without ${HANDMADE_NAME}, and nothing is attached to a published GitHub Release.\nRelease a new version, and attach the files before it is published.`,
      title: 'a version published without the file',
    },
    {
      change: (state) => {
        return Struct.assign(state, {
          commit: ANOTHER_COMMIT,
        });
      },
      text: `This checkout is on beef000, but widgets@1.3.0 is on c0ffee0, so what is built here is not what was released.\n${CHECK_OUT}`,
      title: 'a checkout of another commit',
    },
    {
      change: withChanges('packages/widgets/src/fold.ts'),
      text: `The checkout differs from the released commit, so what is built in it may too: packages/widgets/src/fold.ts is changed or untracked.\n${CLEAN_UP}`,
      title: 'a changed checkout',
    },
    {
      change: withChanges('a', 'b', 'c', 'd', 'e', 'f', 'g'),
      text: `The checkout differs from the released commit, so what is built in it may too: a, b, c, d, e and 2 more are changed or untracked.\n${CLEAN_UP}`,
      title: 'a checkout with many changes, naming the first ones',
    },
  ])('$title, attaching nothing', ({ args = [], change = Function.identity, config = PERSON_CONFIG, reference = HANDMADE_VERSION, text }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(config);
      yield* Ref.update(world.state, change);
      const before = yield* attachedNames(world);

      const exit = yield* attach(
        {
          configFile,
          world,
        },
        args,
        reference,
      );

      const after = yield* attachedNames(world);
      assert.deepStrictEqual(failureTag(exit), Option.some('AttachRefused'));
      assert.strictEqual(refusalText(exit), text);
      assert.deepStrictEqual(after, before);
    });
  });

  it.effect('a version of a Project no run released yet', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* handmadeProject();

      const exit = yield* attach({
        configFile,
        world,
      });

      assert.include(refusalText(exit), 'GitHub has no tag widgets@1.3.0');
    });
  });
});
