import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Function, Option, Path, pipe, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import type { Target } from '#src/features/config/model/release-config.ts';
import { bumpsOf, partitionedChangesets } from '#src/features/plan/lib/partitioned-changesets.ts';
import { repositoryConfigs } from '#src/features/plan/lib/repository-projects.ts';
import { releaseTag, releaseTagPattern } from '#src/features/plan/model/release-tag.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import { repositoryWorkspaces } from '#src/features/workspaces/api/workspace-manifests.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Git } from '#src/shared/api/git.ts';
import { PUSH_TO_MAIN, repositoryFile, repositoryJobPlan } from '#tests/helpers/repository-plan.ts';

/**
 * How long a case may run: each loads every configuration of the repository and reads its git history.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(60));

/**
 * A configuration of the repository, by which the repository's workspaces and every other Project are found.
 */
const ANCHOR_CONFIG = 'projects/release-kit/packages/release-kit/release.config.ts';

/**
 * The manifest naming the repository the run releases from, as `GITHUB_REPOSITORY` gives it.
 */
const REPOSITORY_MANIFEST = 'projects/release-kit/packages/release-kit/package.json';

/**
 * The heading of a version's section in a changelog.
 */
const VERSION_HEADING = /^## (?<version>\d+\.\d+\.\d+\S*)$/u;

/**
 * The repository as release-kit reads it: its root, its workspaces and every Project's loaded configuration.
 */
const repository = Effect.gen(function* () {
  const anchor = yield* repositoryFile(ANCHOR_CONFIG);
  const { root, workspaces } = yield* repositoryWorkspaces(anchor);
  const configs = yield* repositoryConfigs(root, workspaces);

  return {
    configs,
    root,
    workspaces,
  };
});

/**
 * The workspace a target ships.
 */
const workspaceOf = (workspaces: readonly Workspace[], target: Target) => {
  return Array.findFirst(workspaces, (workspace) => {
    return workspace.name === target.workspace;
  });
};

/**
 * The versions a workspace's `CHANGELOG.md` has a section for, newest first as written; none without a changelog.
 */
const changelogVersions = Effect.fnUntraced(function* (root: string, workspace: Workspace) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(root, workspace.folder, 'CHANGELOG.md');
  const exists = yield* fileSystem.exists(file);

  if (!exists) {
    return [];
  }

  const text = yield* fileSystem.readFileString(file);

  return Array.filterMap(String.split(text, '\n'), (line) => {
    return pipe(
      String.match(line, VERSION_HEADING),
      Option.flatMapNullishOr((match) => {
        return match.groups?.version;
      }),
      Result.fromOption(Function.constUndefined),
    );
  });
});

/**
 * Whether the checkout has any tag at all: a shallow clone, as CI's, has none, and then no history can be read.
 */
const hasTags = Effect.fnUntraced(function* (root: string) {
  const run = yield* runProcess(
    ChildProcess.make('git', ['tag', '--list'], {
      cwd: root,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  return String.isNonEmpty(String.trim(run.stdout));
});

/**
 * The problems of one target's history: the newest version its changelog lists before the manifest's is not the
 * nearest tag its tag template matches.
 */
const historyProblems = (root: string, workspaces: readonly Workspace[]) => {
  return Effect.fnUntraced(function* (target: Target) {
    const git = yield* Git;

    const workspace = workspaceOf(workspaces, target);

    if (Option.isNone(workspace)) {
      return [`${target.workspace}: no workspace`];
    }

    const versions = yield* changelogVersions(root, workspace.value);

    const earlier = Array.filter(versions, (version) => {
      return version !== workspace.value.manifest.version;
    });

    if (!Array.isReadonlyArrayNonEmpty(earlier)) {
      return [];
    }

    const newest = Array.max(earlier, VersionOrder);
    const nearest = yield* git.nearestTag(root, releaseTagPattern(target));

    if (Option.contains(nearest, releaseTag(target, newest))) {
      return [];
    }

    return [`${target.workspace}: its nearest tag is ${Option.getOrElse(nearest, Function.constant('none'))}, not ${releaseTag(target, newest)}`];
  });
};

/**
 * The problems of one Project's pending bumps: a bump of a workspace outside its targets, or one that does not raise
 * the version.
 */
const bumpProblems = Effect.fnUntraced(function* (loaded: LoadedConfig) {
  const changesets = yield* Changesets;
  const partitioned = yield* partitionedChangesets(loaded);
  const bumps = yield* bumpsOf(changesets, partitioned.root, partitioned);

  const own = Array.map(loaded.config.targets, (target) => {
    return target.workspace;
  });

  return Array.flatMap(bumps, (bump) => {
    return [
      ...(Array.contains(own, bump.name) ? [] : [`${loaded.config.name}: bumps ${bump.name}, which it does not ship`]),
      ...(VersionOrder(bump.newVersion, bump.oldVersion) > 0 ? [] : [`${loaded.config.name}: bumps ${bump.name} to ${bump.newVersion} from ${bump.oldVersion}`]),
    ];
  });
});

layer(NodeServices.layer, {
  buildPerTest: true,
})("The repository's Projects", (it) => {
  it.effect(
    'ship every package a pending changeset names, so that the pull request check refuses none',
    () => {
      return Effect.gen(function* () {
        const { configs, root } = yield* repository;
        const changesets = yield* Changesets;
        const pending = yield* changesets.pending(root);

        const shipped = Array.flatMap(configs, ({ config }) => {
          return Array.map(config.targets, (target) => {
            return target.workspace;
          });
        });

        const unshipped = pipe(
          pending,
          Array.flatMap((changeset) => {
            return Array.map(changeset.releases, (release) => {
              return release.name;
            });
          }),
          Array.difference(shipped),
          Array.dedupe,
        );

        assert.deepStrictEqual(unshipped, []);
      }).pipe(Effect.provideServiceEffect(Changesets, Changesets.make));
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "each version their own targets alone from their pending changesets, each above its manifest's version",
    () => {
      return Effect.gen(function* () {
        const { configs } = yield* repository;

        const problems = yield* Effect.forEach(configs, bumpProblems, {
          concurrency: 1,
        });

        assert.isNotEmpty(configs);
        assert.deepStrictEqual(Array.flatten(problems), []);
      }).pipe(Effect.provideServiceEffect(Changesets, Changesets.make));
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'read their existing tags as their history: the nearest tag of each npm target is the newest earlier version of its changelog',
    () => {
      return Effect.gen(function* () {
        const { configs, root, workspaces } = yield* repository;
        const tagged = yield* hasTags(root);

        const targets = Array.flatMap(configs, ({ config }) => {
          return Array.filter(config.targets, (target) => {
            return target.kind === 'npm';
          });
        });

        const problems = tagged
          ? yield* Effect.forEach(targets, historyProblems(root, workspaces), {
              concurrency: 1,
            })
          : [];

        assert.deepStrictEqual(Array.flatten(problems), []);
      }).pipe(Effect.provideServiceEffect(Git, Git.make));
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'each plan a push to main over the repository as it is laid out',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const { configs, root } = yield* repository;

        const runs = yield* Effect.forEach(
          configs,
          (loaded) => {
            return Effect.map(
              repositoryJobPlan({
                config: path.relative(root, loaded.file),
                env: PUSH_TO_MAIN,
                manifest: REPOSITORY_MANIFEST,
              }),
              (run) => {
                return [loaded.config.name, run.exit._tag, run.errors];
              },
            );
          },
          {
            concurrency: 1,
          },
        );

        const expected = Array.map(configs, ({ config }) => {
          return [config.name, 'Success', []];
        });

        assert.deepStrictEqual(runs, expected);
      });
    },
    CASE_TIMEOUT,
  );
});
