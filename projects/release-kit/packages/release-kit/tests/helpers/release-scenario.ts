import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, FileSystem, Function, Option, Path, pipe, Record, Ref, type Schema, String, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { buildStage, releaseStage } from '#src/features/steps/lib/release-stages.ts';
import { shippedWorkflow } from '#src/shared/api/shipped-workflow.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';
import { pointedDistTag } from '#tests/helpers/fake-npm.ts';
import { type FakeWorld, type RegistryEntry, runExit, type World, worldFacts } from '#tests/helpers/fake-world.ts';
import { configModuleText } from '#tests/helpers/release-config-files.ts';
import { inWorld, type PortOverrides } from '#tests/helpers/world-services.ts';

/**
 * A Project of one npm target, `@acme/widgets`, tagged `widgets@<version>`, with one `prod` lane fed by releases and
 * approved on npm.
 */
export const WIDGETS_CONFIG: ReleaseConfigInput = {
  lanes: {
    prod: {
      approval: true,
      source: 'release',
    },
  },
  name: 'widgets',
  targets: [
    {
      kind: 'npm',
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
};

/**
 * The widgets Project in a `next` prerelease train: a `next` release lane beside `prod`.
 */
export const WIDGETS_TRAIN_CONFIG: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  lanes: {
    next: {
      approval: true,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  prerelease: 'next',
};

/**
 * The gadgets Project, sharing `.changeset/` with widgets: `@acme/gadgets`, tagged `gadgets@<version>`, into `prod`.
 */
export const GADGETS_CONFIG: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  name: 'gadgets',
  targets: [
    {
      kind: 'npm',
      tag: 'gadgets@{version}',
      workspace: '@acme/gadgets',
    },
  ],
};

/**
 * The changelog entry of `@acme/widgets` 1.3.0, the body its GitHub Release gets.
 */
export const WIDGETS_ENTRY = '### Minor Changes\n\n- 1a2b3c4: Widgets fold flat.';

/**
 * The `prod` Deployment of `@acme/widgets` 1.3.0 a reviewer rejected: a `failure` status carrying the marker, and a
 * later status that does not undo it.
 */
export const REJECTED_DEPLOYMENT: Deployment = {
  environment: 'widgets/prod',
  id: 7,
  payload: {
    handle: '@acme/widgets@1.3.0',
    run: 'run-1',
    target: '@acme/widgets',
    version: '1.3.0',
  },
  ref: 'widgets@1.3.0',
  statuses: [
    {
      description: REJECTION_MARKER,
      state: 'failure',
    },
    {
      description: 'Awaiting approval on npm',
      state: 'pending',
    },
  ],
};

/**
 * A push to the default branch.
 */
export const PUSH_TO_MAIN = ReleaseEventSchema.cases.push.make({
  branch: 'main',
});

/**
 * A repository of workspaces under `packages/`, with `@acme/widgets` (manifest at the given version, naming
 * `acme/widgets`, with a changelog that has 1.3.0's entry) and the given release configuration at its root: the path
 * of the configuration file.
 */
export const widgetsRepository = Effect.fn('widgetsRepository')(function* (version: string, config: Schema.Json = WIDGETS_CONFIG) {
  const path = yield* Path.Path;

  const files: FileTree = {
    '.github/workflows/release-kit.yml': yield* shippedWorkflow(),
    'package.json': {
      name: 'acme',
      private: true,
      workspaces: ['packages/*'],
    },
    'packages/widgets/CHANGELOG.md': `# @acme/widgets\n\n## 1.3.0\n\n${WIDGETS_ENTRY}\n\n## 1.2.0\n\n### Patch Changes\n\n- 0f0f0f0: Widgets spin.\n`,
    'packages/widgets/package.json': {
      name: '@acme/widgets',
      repository: {
        type: 'git',
        url: 'git+https://github.com/acme/widgets.git',
      },
      version,
    },
    'release.config.ts': yield* configModuleText(config),
  };

  const root = yield* temporaryDirectory(files).pipe(Effect.orDie);

  return path.join(root, 'release.config.ts');
});

/**
 * The thin workflow of `widgets`, whose runs call the reusable workflow.
 */
export const WIDGETS_WORKFLOW = '.github/workflows/widgets-release.yml';

/**
 * The environment of a GitHub Actions job of `acme/widgets` in the given run.
 */
export const jobEnv = (run: string) => {
  return ConfigProvider.fromEnv({
    env: {
      GITHUB_REPOSITORY: 'acme/widgets',
      GITHUB_RUN_ID: run,
    },
  });
};

/**
 * Records in the world that a run ran the thin workflow of `widgets`, as GitHub does when it starts the run.
 */
export const startRun = (world: FakeWorld, run: string) => {
  return Ref.update(world.state, (state): World => {
    return {
      ...state,
      runs: Record.set(state.runs, run, WIDGETS_WORKFLOW),
    };
  });
};

/**
 * The environment of a GitHub Actions job of `acme/widgets`.
 */
export const JOB_ENV = ConfigProvider.fromEnv({
  env: {
    GITHUB_REPOSITORY: 'acme/widgets',
  },
});

/**
 * The stages of a workflow run: the build stage, the meeting point of concurrent runs, then the release stage inside
 * the target's concurrency group.
 */
const stages = (world: FakeWorld, meeting: Effect.Effect<void>) => {
  return Effect.fnUntraced(function* (configFile: string, event: ReleaseEvent) {
    const artifacts = yield* buildStage(configFile, event);
    yield* meeting;

    return yield* world.group.withPermits(1)(releaseStage(configFile, event, artifacts));
  });
};

/**
 * One run of the reusable workflow for an event against the world, as GitHub Actions runs it in a job of
 * `acme/widgets` (the run's id is its name, which a rerun of the run keeps): the build stage, then the release stage
 * inside the target's concurrency group, each observing and planning afresh; concurrent runs given one meeting point
 * (`meetingPoint`) start their release stages together. Its exit, interrupted where the world cut it off.
 */
export const workflowRunOn = (event: ReleaseEvent, meeting: Effect.Effect<void> = Effect.void) => {
  return (world: FakeWorld, configFile: string, run: string) => {
    return Effect.andThen(startRun(world, run), stages(world, meeting)(configFile, event).pipe(inWorld(world, run), Effect.provideService(ConfigProvider.ConfigProvider, jobEnv(run)), runExit(world)));
  };
};

/**
 * Runs an effect as a maintainer's command on their machine against the world: the platform services are the world's
 * fakes (with the case's overrides), standing for the maintainer's npm and `gh` logins, and no job environment is set
 * beyond the repository.
 */
export const onMaintainersMachine = (world: FakeWorld, overrides: PortOverrides = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(
      inWorld(world, 'maintainer', overrides),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv({
          env: {
            GITHUB_REPOSITORY: 'acme/widgets',
          },
        }),
      ),
      Effect.exit,
    );
  };
};

/**
 * A maintainer's decision on npmjs.com about a version of `@acme/widgets` the registry holds: the entry it leaves, none
 * where the version is freed.
 */
const decideOnNpm = (world: FakeWorld, version: string, decision: (entry: RegistryEntry) => Option.Option<RegistryEntry>) => {
  return Ref.update(world.state, (state): World => {
    const versions = Option.getOrElse(Record.get(state.registry, '@acme/widgets'), Record.empty<string, RegistryEntry>);

    const decided = pipe(
      Record.get(versions, version),
      Option.flatMap(decision),
      Option.match({
        onNone: () => {
          return Record.remove(versions, version);
        },
        onSome: (entry) => {
          return Record.set(versions, version, entry);
        },
      }),
    );

    const published = Option.exists(Record.get(decided, version), (entry) => {
      return entry.status === 'published';
    });

    const distTag = pipe(Record.get(versions, version), Option.map(Struct.get('distTag')));

    return {
      ...state,
      distTags: published && Option.isSome(distTag) ? pointedDistTag(distTag.value, version)(state, '@acme/widgets') : state.distTags,
      registry: Record.set(state.registry, '@acme/widgets', decided),
    };
  });
};

/**
 * A maintainer approves a staged version of `@acme/widgets` on npmjs.com: the registry publishes it and points the
 * dist-tag it was staged under at it.
 */
export const approveOnNpm = (world: FakeWorld, version: string) => {
  return decideOnNpm(world, version, (entry) => {
    const published: RegistryEntry = {
      ...entry,
      status: 'published',
    };

    return Option.some(published);
  });
};

/**
 * A maintainer rejects a staged version of `@acme/widgets` on npmjs.com: the registry frees it.
 */
export const rejectOnNpm = (world: FakeWorld, version: string) => {
  return decideOnNpm(world, version, Option.none);
};

/**
 * A commit of the widgets repository and the version of `@acme/widgets` its manifest has.
 */
export interface WidgetsCheckout {
  readonly commit: string;
  readonly version: string;
}

/**
 * Moves the checkout of the widgets repository to a new commit whose `@acme/widgets` manifest has a new version.
 */
export const checkoutVersion = Effect.fn('checkoutVersion')(function* (world: FakeWorld, configFile: string, { commit, version }: WidgetsCheckout) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = path.join(path.dirname(configFile), 'packages/widgets/package.json');
  const text = yield* fileSystem.readFileString(manifest).pipe(Effect.orDie);

  yield* fileSystem.writeFileString(manifest, String.replace(text, /"version": "[^"]+"/u, `"version": "${version}"`)).pipe(Effect.orDie);

  yield* Ref.update(world.state, (state): World => {
    return {
      ...state,
      commit,
    };
  });
});

/**
 * One run of the reusable workflow for a push to the default branch ({@link workflowRunOn}).
 */
export const workflowRun = workflowRunOn(PUSH_TO_MAIN);

/**
 * Cuts the next run off right after the given write, as a cancelled job or a lost runner would.
 */
export const cutOffAfter = (world: FakeWorld, writes: number) => {
  return Ref.update(world.state, (state): World => {
    return {
      ...state,
      counters: {
        ...state.counters,
        writes: 0,
      },
      cutOffAfter: Option.some(writes),
    };
  });
};

/**
 * Lets the next run run to its end.
 */
export const uncut = (world: FakeWorld) => {
  return Ref.update(world.state, (state): World => {
    return {
      ...state,
      cutOffAfter: Option.none(),
    };
  });
};

/**
 * The durable facts of the world now.
 */
export const factsOf = (world: FakeWorld) => {
  return Effect.map(Ref.get(world.state), worldFacts);
};

/**
 * How many writes the world has counted since the last cut-off was set.
 */
export const writesOf = (world: FakeWorld) => {
  return Effect.map(Ref.get(world.state), (state) => {
    return state.counters.writes;
  });
};

/**
 * The summary a run reported, empty for one that reported none.
 */
export const summaryOf = (world: FakeWorld, run: string) => {
  return Effect.map(Ref.get(world.state), (state) => {
    return Option.match(Record.get(state.reports, run), {
      onNone: Function.constant(''),
      onSome: (report) => {
        return report.summary;
      },
    });
  });
};
