import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Function, Option, Path, Result, Struct } from 'effect';

import type { FilesTarget } from '#src/features/config/model/release-config.ts';
import { type ReleaseFile, withVersion } from '#src/features/config/model/release-files.ts';
import { readyReleaseFile } from '#src/features/kinds/lib/release-file.ts';
import { ReleaseFileRefused } from '#src/features/kinds/model/release-file-failures.ts';
import type { FileRelease } from '#src/features/plan/model/files-plan.ts';
import { writeArtifact } from '#src/features/steps/api/artifact-files.ts';
import type { ReleasedProject } from '#src/features/steps/lib/release-stages.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import { BuildScripts } from '#src/shared/api/build-scripts.ts';

/**
 * A `files` target with the workspace it ships.
 */
interface FilesTargetWorkspace {
  readonly target: FilesTarget;
  readonly workspace: Workspace;
}

/**
 * The `files` target of a workspace with its workspace.
 */
export const filesWorkspace = Effect.fn('filesWorkspace')(function* (targets: readonly TargetWorkspace[], workspace: string) {
  const found = Array.findFirst(targets, (candidate): candidate is FilesTargetWorkspace => {
    return candidate.target.kind === 'files' && candidate.target.workspace === workspace;
  });

  // The plan only releases the configuration's `files` targets, which `targets` resolved one by one.
  return yield* Effect.fromOption(found).pipe(Effect.orDie);
});

/**
 * The files of a target a release is to be built, in the order it names them. A name the target no longer has is one
 * the version was drafted with before the configuration changed: it is refused, since the release would never have it.
 */
const wantedFiles = Effect.fn('wantedFiles')(function* (target: FilesTarget, { files, version, workspace }: FileRelease) {
  return yield* Effect.forEach(
    files,
    (name) => {
      const found = Array.findFirst(target.files, (file) => {
        return withVersion(file.name, version) === name;
      });

      return Effect.fromOption(found, () => {
        return ReleaseFileRefused.make({
          fix: 'Name it in the configuration again, or release a new version, which carries the files the configuration names.',
          message: `${workspace} ${version} is to be released with \`${name}\`, which its files target no longer names.`,
        });
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The files built together: by one run of a script, or by none.
 */
export interface FileGroup {
  readonly files: readonly ReleaseFile[];
  readonly script: Option.Option<string>;
}

/**
 * The files in groups that share one run of their script, in the order of the configuration, those without a script
 * first: they are taken as they lie in the repository, before a script changes it.
 */
export const fileGroups = (files: readonly ReleaseFile[]): readonly FileGroup[] => {
  const scripts = Array.dedupe(
    Array.filterMap(files, ({ buildScript }) => {
      return Result.fromNullishOr(buildScript, Function.constUndefined);
    }),
  );

  return Array.map([Option.none<string>(), ...Array.map(scripts, Option.some)], (script) => {
    return {
      files: Array.filter(files, ({ buildScript }) => {
        return buildScript === Option.getOrUndefined(script);
      }),
      script,
    };
  });
};

/**
 * Builds and hands over the files of one release: each group's script run once in the
 * workspace's folder, then each of its files made ready and written into a folder of its own.
 * A packed file is removed once it is written, so that the runner's disk holds each only once.
 */
const buildRelease = Effect.fn('buildRelease')(function* ({ root, targets }: Pick<ReleasedProject, 'root' | 'targets'>, release: FileRelease, out: string) {
  const path = yield* Path.Path;
  const buildScripts = yield* BuildScripts;
  const { target, workspace } = yield* filesWorkspace(targets, release.workspace);
  const files = yield* wantedFiles(target, release);
  const folder = path.join(root, workspace.folder);

  /**
   * Makes one file ready and writes its artifact.
   */
  const handOver = Effect.fnUntraced(function* (file: ReleaseFile) {
    const ready = yield* readyReleaseFile(folder, file, release.version);

    return yield* writeArtifact(out, {
      ...Struct.pick(release, ['commit', 'version', 'workspace']),
      file: Struct.pick(ready, ['file', 'name']),
      kind: 'files',
    });
  }, Effect.scoped);

  /**
   * Runs a group's script, then hands its files over.
   */
  const buildGroup = Effect.fnUntraced(function* (group: FileGroup) {
    if (Option.isSome(group.script)) {
      yield* buildScripts.run(folder, group.script.value);
    }

    return yield* Effect.forEach(group.files, handOver, {
      concurrency: 1,
    });
  });

  const folders = yield* Effect.forEach(fileGroups(files), buildGroup, {
    concurrency: 1,
  });

  return Array.flatten(folders);
});

/**
 * The `Build` step of the release files the plan releases: each release's files built by the scripts that build them
 * and written, each with its `artifact.json`, into folders under `out`. Returns the folders.
 */
export const buildFiles = Effect.fn('buildFiles')(function* (project: Pick<ReleasedProject, 'root' | 'targets'>, releases: readonly FileRelease[], out: string) {
  const folders = yield* Effect.forEach(
    releases,
    (release) => {
      return buildRelease(project, release, out);
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(folders);
});
