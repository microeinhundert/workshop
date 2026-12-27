import { Array, Effect, Filter, Option, pipe, Record, Ref, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { deployJob } from '#src/features/steps/lib/stage-jobs.ts';
import type { GitHubRelease, ReleaseAsset } from '#src/shared/model/github-records.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { type FakeWorld, makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { filesRepository } from '#tests/helpers/files-scenario.ts';
import { FILES_CONFIG } from '#tests/helpers/observed-files.ts';
import { checkoutVersion, cutOffAfter, factsOf, PUSH_TO_MAIN, uncut, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { EVERY_TARGET, inJob } from '#tests/helpers/workflow-jobs.ts';
import type { PortOverrides } from '#tests/helpers/world-services.ts';

/**
 * The Project of files only, claiming the repository's latest badge.
 */
const LATEST_FILES_CONFIG: ReleaseConfigInput = {
  ...FILES_CONFIG,
  github: {
    latest: true,
  },
};

/**
 * The commit `@acme/widgets` 1.4.0 is on.
 */
export const NEXT_COMMIT = 'c0ffee0000000000000000000000000000000002';

/**
 * The writes of a run that releases both files of `@acme/widgets`: the tag, the draft, an upload per file, the
 * Deployment, its `in_progress`, the publication and its `success`.
 */
export const RELEASE_WRITES = 8;

/**
 * The write after which both files are attached and no Deployment exists yet.
 */
export const FILES_ATTACHED = 4;

/**
 * A repository of `@acme/widgets` at 1.3.0 whose Project releases files, and a world whose GitHub knows nothing of it.
 */
export const filesProject = Effect.gen(function* () {
  const configFile = yield* filesRepository('1.3.0', LATEST_FILES_CONFIG);
  const world = yield* makeWorld();

  return {
    configFile,
    world,
  };
});

/**
 * A repository and a world whose first run, `run-1`, was cut off right after the given write.
 */
export const cutOffProject = Effect.fnUntraced(function* (write: number) {
  const project = yield* filesProject;

  yield* cutOffAfter(project.world, write);
  yield* workflowRun(project.world, project.configFile, 'run-1');
  yield* uncut(project.world);

  return project;
});

/**
 * Moves the checkout on to the commit that has `@acme/widgets` at 1.4.0.
 */
export const checkoutNext = (world: FakeWorld, configFile: string) => {
  return checkoutVersion(world, configFile, {
    commit: NEXT_COMMIT,
    version: '1.4.0',
  });
};

/**
 * Moves the checkout back to the commit that has `@acme/widgets` at 1.3.0, as a rerun of its run checks it out.
 */
export const checkoutFirst = (world: FakeWorld, configFile: string) => {
  return checkoutVersion(world, configFile, {
    commit: RELEASED_COMMIT,
    version: '1.3.0',
  });
};

/**
 * How the deploy job of a push ends when it alone runs, the given operations of the platforms replaced.
 */
export const deployAlone = (world: FakeWorld, configFile: string, overrides: PortOverrides = {}) => {
  return deployJob(
    {
      configFlag: configFile,
      event: PUSH_TO_MAIN,
    },
    EVERY_TARGET,
  ).pipe(inJob(world, 'run-1', overrides), Effect.exit);
};

/**
 * A GitHub whose first answer about each tag of the given releases is those of them on it, and every other one the
 * world's: what a job sees when somebody changes a release after the job planned.
 */
export const changedAfterPlanning = Effect.fnUntraced(function* (world: FakeWorld, planned: readonly GitHubRelease[]) {
  const unanswered = yield* Ref.make(planned);

  const overrides: PortOverrides = {
    github: {
      releases: Effect.fnUntraced(function* (tag: string) {
        const isOnTag = Filter.fromPredicate((release: GitHubRelease) => {
          return release.tag === tag;
        });

        const answer = yield* Ref.modify(unanswered, Array.partition(isOnTag));

        if (Array.isReadonlyArrayNonEmpty(answer)) {
          return answer;
        }

        return yield* fakeGitHub(world).releases(tag);
      }),
    },
  };

  return overrides;
});

/**
 * A person changes the GitHub Release of `@acme/widgets` 1.3.0 by hand.
 */
export const changeRelease = (world: FakeWorld, change: (release: GitHubRelease) => GitHubRelease) => {
  return Ref.update(world.state, (state): World => {
    return Struct.assign(state, {
      releases: Array.map(state.releases, (release) => {
        if (release.tag !== 'widgets@1.3.0') {
          return release;
        }

        return change(release);
      }),
    });
  });
};

/**
 * Something changes the files of the GitHub Release of `@acme/widgets` 1.3.0.
 */
export const changeFiles = (world: FakeWorld, change: (assets: readonly ReleaseAsset[]) => readonly ReleaseAsset[]) => {
  return changeRelease(world, (release) => {
    return Struct.assign(release, {
      assets: change(release.assets),
    });
  });
};

/**
 * A person deletes `schema.json` from the GitHub Release of `@acme/widgets` 1.3.0.
 */
export const deleteSchema = (world: FakeWorld) => {
  return changeFiles(
    world,
    Array.filter((asset) => {
      return asset.name !== 'schema.json';
    }),
  );
};

/**
 * What the world shows of files: each GitHub Release by its tag, as `draft` or `published` with its files' names, each
 * Deployment by its version with its states, newest first, and the tag that has the latest badge.
 */
export const shownFiles = Effect.fnUntraced(function* (world: FakeWorld) {
  const facts = yield* factsOf(world);

  const latest = pipe(
    facts.latest,
    Option.flatMap((id) => {
      return Array.findFirst(facts.releases, (release) => {
        return release.id === id;
      });
    }),
    Option.map(Struct.get('tag')),
  );

  return {
    deployments: Array.map(facts.deployments, ({ payload, statuses }) => {
      return `${payload.version}: ${Array.join(Array.map(statuses, Struct.get('state')), ' < ')}`;
    }),
    latest: Option.getOrNull(latest),
    releases: Record.fromIterableWith(facts.releases, ({ assets, draft, tag }) => {
      return [tag, `${draft ? 'draft' : 'published'} with ${Array.join(Array.map(assets, Struct.get('name')), ', ')}`];
    }),
  };
});

/**
 * The descriptions of the statuses of every Deployment in the world.
 */
export const descriptionsOf = Effect.fnUntraced(function* (world: FakeWorld) {
  const { deployments } = yield* factsOf(world);

  return Array.flatMap(deployments, ({ statuses }) => {
    return Array.map(statuses, Struct.get('description'));
  });
});

/**
 * How many writes a run makes in a world.
 */
export const writesDuring = Effect.fnUntraced(function* <Value, Failure, Requirements>(world: FakeWorld, run: Effect.Effect<Value, Failure, Requirements>) {
  const before = yield* writesOf(world);

  yield* run;

  const after = yield* writesOf(world);

  return after - before;
});
