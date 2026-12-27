import { commandRuns } from '@microeinhundert/test-kit';
import { Array, DateTime, Effect, FileSystem, Path, Record, Ref, Struct } from 'effect';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { GitHubRefused, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { COMMITTED_AT, type FakeWorld, makeWorld, runExit, type World } from '#tests/helpers/fake-world.ts';
import { filesRepository } from '#tests/helpers/files-scenario.ts';
import { HANDMADE_ARCHIVE, PERSON_CONFIG, releasing } from '#tests/helpers/person-files.ts';
import { onMaintainersMachine, workflowRun } from '#tests/helpers/release-scenario.ts';
import { workflowRunOn } from '#tests/helpers/workflow-jobs.ts';
import { type PortOverrides, withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = commandRuns(releaseKitCommand);

/**
 * The version every case attaches to.
 */
export const HANDMADE_VERSION = '@acme/widgets@1.3.0';

/**
 * The archive a person attaches to it.
 */
export const HANDMADE_NAME = 'widgets-1.3.0.tar.gz';

/**
 * `@acme/widgets` with two files a person builds: the archive, and a manual the `manual` script prints.
 */
export const TWO_HANDMADE_CONFIG = releasing(HANDMADE_ARCHIVE, {
  builder: 'person',
  buildScript: 'manual',
  file: 'dist/manual.pdf',
  name: 'manual.pdf',
});

/**
 * What the world shows of the version of {@link TWO_HANDMADE_CONFIG} once it is out.
 */
export const TWO_HANDMADE_RELEASED = {
  deployments: ['1.3.0: success < in_progress < pending'],
  latest: 'widgets@1.3.0',
  releases: {
    'widgets@1.3.0': `published with ${HANDMADE_NAME}, manual.pdf`,
  },
};

/**
 * Writes a file of `@acme/widgets`' workspace, as a build by hand does.
 */
export const writeBuilt = Effect.fnUntraced(function* (configFile: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(path.dirname(configFile), 'packages/widgets', name);

  yield* fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });

  yield* fileSystem.writeFileString(file, 'built by hand');

  return file;
}, Effect.orDie);

/**
 * An hour before the commit a world's checkout is on.
 */
export const BEFORE_COMMIT = DateTime.subtract(COMMITTED_AT, {
  hours: 1,
});

/**
 * An hour after the commit a world's checkout is on.
 */
export const AFTER_COMMIT = DateTime.add(COMMITTED_AT, {
  hours: 1,
});

/**
 * Dates a built file.
 */
export const dateBuilt = Effect.fnUntraced(function* (file: string, at: DateTime.Utc) {
  const fileSystem = yield* FileSystem.FileSystem;
  const date = DateTime.toDate(at);

  yield* fileSystem.utimes(file, date, date);
}, Effect.orDie);

/**
 * The world with files of its checkout tracked, by their paths from the repository's root.
 */
export const withTracked = (...tracked: readonly string[]) => {
  return (state: World): World => {
    const tree = Record.fromIterableWith(tracked, (file) => {
      return [file, 'built by hand'];
    });

    return Struct.assign(state, {
      trees: Record.set(state.trees, state.commit, tree),
    });
  };
};

/**
 * The world with files changed in its checkout.
 */
export const withChanges = (...changed: readonly string[]) => {
  return (state: World): World => {
    return Struct.assign(state, {
      workingTree: Struct.assign(state.workingTree, {
        changed,
      }),
    });
  };
};

/**
 * A repository of `@acme/widgets` at 1.3.0 whose archive a person builds, by hand and after the release's commit, with
 * a world whose GitHub knows nothing of it. The `manual` script prints the manual.
 */
export const handmadeProject = Effect.fnUntraced(function* (config: ReleaseConfigInput = PERSON_CONFIG) {
  const configFile = yield* filesRepository('1.3.0', config);

  const world = yield* makeWorld((empty) => {
    return Struct.assign(empty, {
      scriptOutputs: {
        manual: {
          'dist/manual.pdf': 'printed',
        },
      },
    });
  });

  yield* writeBuilt(configFile, 'dist/widgets/widgets');

  return {
    configFile,
    world,
  };
});

/**
 * {@link handmadeProject} after its first run, `run-1`, which left the draft waiting for the person's files.
 */
export const waitingProject = Effect.fnUntraced(function* (config: ReleaseConfigInput = PERSON_CONFIG) {
  const project = yield* handmadeProject(config);

  yield* workflowRun(project.world, project.configFile, 'run-1');

  return project;
});

/**
 * A repository, the world its GitHub is, and what a case replaces of the platforms.
 */
interface AttachPlace {
  readonly configFile: string;
  readonly overrides?: PortOverrides;
  readonly world: FakeWorld;
}

/**
 * `release-kit attach` for the version on a person's machine: how it ends, interrupted where the world cuts it off.
 */
export const attach = ({ configFile, overrides = {}, world }: AttachPlace, args: readonly string[] = [], reference: string = HANDMADE_VERSION) => {
  return releaseKit(['attach', reference, '--config', configFile, ...args]).pipe(withWorldPlatforms(world, overrides), onMaintainersMachine(world), Effect.flatten, runExit(world));
};

/**
 * The runs of the release workflow a command started, each run in turn as GitHub would, and how each ended.
 */
export const startedRuns = Effect.fnUntraced(function* (world: FakeWorld, configFile: string) {
  const { dispatches } = yield* Ref.get(world.state);

  return yield* Effect.forEach(
    dispatches,
    (dispatch, index) => {
      return workflowRunOn(
        ReleaseEventSchema.cases.dispatch.make({
          branch: dispatch.ref,
        }),
      )(world, configFile, `run-started-${index}`);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * GitHub's refusal of a request for a permission the token lacks, or of something it does not show the token.
 */
export const refusedByGitHub = (message: string) => {
  return GitHubRequestFailed.make({
    fix: 'Use a token that may do it.',
    message,
    reason: GitHubRefused.make({
      status: 403,
    }),
  });
};

/**
 * The files the world's releases hold, by name.
 */
export const attachedNames = (world: FakeWorld) => {
  return Effect.map(Ref.get(world.state), ({ releases }) => {
    return Array.flatMap(releases, ({ assets }) => {
      return Array.map(assets, Struct.get('name'));
    });
  });
};
