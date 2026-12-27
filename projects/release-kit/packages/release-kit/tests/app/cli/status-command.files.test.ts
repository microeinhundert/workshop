import { assert, layer } from '@effect/vitest';
import { commandRuns, printedText } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, pipe, Ref, String, Struct } from 'effect';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { GitHubRefused, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { GitHubRelease } from '#src/shared/model/github-records.ts';
import { waitingProject } from '#tests/helpers/attach-scenario.ts';
import type { FakeWorld, World } from '#tests/helpers/fake-world.ts';
import { changeRelease, checkoutNext, cutOffProject, deleteSchema, FILES_ATTACHED, filesProject, RELEASE_WRITES } from '#tests/helpers/files-run.ts';
import { cutOffAfter, onMaintainersMachine, uncut, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import { type PortOverrides, withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = commandRuns(releaseKitCommand);

/**
 * What `status` prints of the files of `@acme/widgets`: the lines below its heading, up to the next one.
 */
const filesStatus = Effect.fnUntraced(function* (world: FakeWorld, configFile: string, overrides: PortOverrides = {}) {
  const exit = yield* releaseKit(['status', '--config', configFile]).pipe(withWorldPlatforms(world, overrides), onMaintainersMachine(world));
  const lines = yield* TestConsole.logLines;

  assert.isTrue(Exit.isSuccess(exit));

  return pipe(
    printedText(lines),
    String.split('\n'),
    Array.dropWhile((line) => {
      return line !== '### Files of `@acme/widgets`';
    }),
    Array.drop(1),
    Array.takeWhile((line) => {
      return !String.startsWith(line, '### ');
    }),
    Array.filter(String.isNonEmpty),
  );
});

/**
 * A GitHub that lists no drafts, as it answers a token without push access.
 */
const withoutDrafts = (world: FakeWorld): PortOverrides => {
  return {
    github: {
      releases: Effect.fnUntraced(function* (tag: string) {
        const { releases } = yield* Ref.get(world.state);

        return Array.filter(releases, (release: GitHubRelease) => {
          return release.tag === tag && !release.draft;
        });
      }),
    },
  };
};

/**
 * A GitHub that refuses to list the Deployments.
 */
const WITHOUT_DEPLOYMENTS: PortOverrides = {
  github: {
    deployments: () => {
      return Effect.fail(
        GitHubRequestFailed.make({
          fix: 'Use a GitHub token with `Deployments: read` access to the repository.',
          message: 'GitHub answered 403: Resource not accessible by integration.',
          reason: GitHubRefused.make({
            status: 403,
          }),
        }),
      );
    },
  },
};

// A test console per case, so each reads only what its own run printed.
layer(SCENARIO_SERVICES, {
  buildPerTest: true,
})('release-kit status, a files target', (it) => {
  it.effect('says that no version is released before the first run, writing nothing', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* filesProject;
      const before = yield* writesOf(world);

      const printed = yield* filesStatus(world, configFile);
      const after = yield* writesOf(world);

      assert.deepStrictEqual(printed, ['- `prod`: released none']);
      assert.strictEqual(after, before);
    });
  });

  it.effect('names the version a lane released, and the next one with each file its draft still lacks', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(RELEASE_WRITES);

      yield* checkoutNext(world, configFile);
      yield* cutOffAfter(world, 2);
      yield* workflowRun(world, configFile, 'run-2');
      yield* uncut(world);

      const printed = yield* filesStatus(world, configFile);

      assert.deepStrictEqual(printed, ['- `prod`: released 1.3.0', '- 1.4.0 is not released: its draft GitHub Release lacks `schema.json` (from the workflow), `widgets-1.4.0.tar.gz` (from the workflow).']);
    });
  });

  it.effect('names the file a version waits for a person to build, with the command that attaches it and the way to give it up', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      const printed = yield* filesStatus(world, configFile);

      assert.deepStrictEqual(printed, [
        '- `prod`: released none',
        `- 1.3.0 is not released: its draft GitHub Release lacks \`widgets-1.3.0.tar.gz\` (from a person). In a checkout of widgets@1.3.0, attach with \`npx release-kit attach @acme/widgets@1.3.0 --config ${configFile}\`, or give the version up with a manual run of the release workflow whose \`reject\` input is \`@acme/widgets@1.3.0\`.`,
      ]);
    });
  });

  it.effect('says of a complete draft with a Deployment that any run publishes it', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED + 1);
      const printed = yield* filesStatus(world, configFile);

      assert.deepStrictEqual(printed, ['- `prod`: released none', '- 1.3.0 is not released: its draft GitHub Release has every file, and a run of the release workflow publishes it.']);
    });
  });

  it.effect('names the run to rerun for a complete draft without a Deployment, which no later commit’s run publishes', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      const printed = yield* filesStatus(world, configFile);

      assert.deepStrictEqual(printed, ['- `prod`: released none', '- 1.3.0 is not released: its draft GitHub Release has every file, but its run was cut off before it published it: rerun the run that tagged widgets@1.3.0.']);
    });
  });

  it.effect('says of a complete draft without its tag that the tag is missing', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED + 1);

      yield* Ref.update(world.state, (state): World => {
        return Struct.assign(state, {
          tags: {},
        });
      });

      const printed = yield* filesStatus(world, configFile);

      assert.deepStrictEqual(printed, ['- `prod`: released none', '- 1.3.0 is not released: its draft GitHub Release has every file, but no tag widgets@1.3.0: put the tag on the commit its files are built from.']);
    });
  });

  it.effect('says nothing of who publishes a complete draft where the token may not read the Deployments', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      const printed = yield* filesStatus(world, configFile, WITHOUT_DEPLOYMENTS);

      assert.deepStrictEqual(printed, ['- `prod`: released unconfirmed', '- 1.3.0 is not released: its draft GitHub Release has every file.']);
    });
  });

  it.effect('says of a published release that its run is still to finish', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(RELEASE_WRITES - 1);
      const printed = yield* filesStatus(world, configFile);

      assert.deepStrictEqual(printed, ['- `prod`: released none', '- 1.3.0 is published with every file, but not recorded as released: a run of the release workflow finishes it.']);
    });
  });

  it.effect('says what a release published by hand lacks for good', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);

      yield* deleteSchema(world);
      yield* changeRelease(world, (release) => {
        return Struct.assign(release, {
          draft: false,
        });
      });

      const printed = yield* filesStatus(world, configFile);

      assert.deepStrictEqual(printed, ['- `prod`: released none', '- 1.3.0 is published without `schema.json` (from the workflow): release a new version, since nothing is attached to a published GitHub Release.']);
    });
  });

  it.effect('says of a tagged version without a GitHub Release that a draft shows only to a token with push access', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      const printed = yield* filesStatus(world, configFile, withoutDrafts(world));

      assert.deepStrictEqual(printed, ['- `prod`: released none', '- 1.3.0 is tagged, but no GitHub Release of it is seen: a draft shows only to a token with push access.']);
    });
  });

  it.effect('reports the released version as unconfirmed where the token may not read the Deployments', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(RELEASE_WRITES);
      const printed = yield* filesStatus(world, configFile, WITHOUT_DEPLOYMENTS);

      assert.deepStrictEqual(printed, ['- `prod`: released unconfirmed']);
    });
  });

  it.effect('leaves out a version published before its workspace had the target', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);

      yield* changeRelease(world, (release) => {
        return Struct.assign(release, {
          assets: [],
          draft: false,
        });
      });

      const printed = yield* filesStatus(world, configFile);

      assert.deepStrictEqual(printed, ['- `prod`: released none']);
    });
  });
});
