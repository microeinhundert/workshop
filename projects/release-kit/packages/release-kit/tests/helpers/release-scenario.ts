import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, Function, Option, Path, Record, Ref, type Schema } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { buildStage, releaseStage } from '#src/features/steps/lib/release-stages.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';
import { type FakeWorld, runExit, type World, worldFacts } from '#tests/helpers/fake-world.ts';
import { configModuleText } from '#tests/helpers/release-config-files.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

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
export const PUSH_TO_MAIN = ReleaseEventSchema.make({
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
 * The environment of a GitHub Actions job of `acme/widgets`.
 */
export const JOB_ENV = ConfigProvider.fromEnv({
  env: {
    GITHUB_REPOSITORY: 'acme/widgets',
  },
});

/**
 * The stages of a workflow run: the build stage, then the release stage inside the target's concurrency group.
 */
const stages = Effect.fnUntraced(function* (world: FakeWorld, configFile: string, event: ReleaseEvent) {
  const artifacts = yield* buildStage(configFile, event);

  return yield* world.group.withPermits(1)(releaseStage(configFile, event, artifacts));
});

/**
 * One run of the reusable workflow for an event against the world, as GitHub Actions runs it in a job of
 * `acme/widgets`: the build stage, then the release stage inside the target's concurrency group, each observing and
 * planning afresh. Its exit, interrupted where the world cut it off.
 */
export const workflowRunOn = (event: ReleaseEvent) => {
  return (world: FakeWorld, configFile: string, run: string) => {
    return stages(world, configFile, event).pipe(inWorld(world, run), Effect.provideService(ConfigProvider.ConfigProvider, JOB_ENV), runExit(world));
  };
};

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
