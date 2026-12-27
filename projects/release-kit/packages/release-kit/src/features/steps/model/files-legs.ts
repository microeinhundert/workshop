import { Array, Function, Option, Order, pipe, type Predicate, Schema, String, Struct } from 'effect';

import { comparableLabels, type RunnerLabels, RunnerLabelsSchema, runnerOf } from '#src/features/config/model/file-runner.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { withVersion } from '#src/features/config/model/release-files.ts';
import type { FileRelease } from '#src/features/plan/model/files-plan.ts';
import { filesTargetOf } from '#src/features/plan/model/release-lanes.ts';

/**
 * One entry of the `files` matrix: the job that builds the files of one target on one runner of their own.
 */
const FileLegSchema = Schema.Struct({
  /**
   * The name of the workflow artifact the job hands its files over in, which no other job of the run has
   * ({@link artifactName}).
   */
  artifact: Schema.NonEmptyString,
  /**
   * The labels of the runner, as the job's `runs-on` takes them.
   */
  runner: RunnerLabelsSchema,
  target: Schema.NonEmptyString,
});

/**
 * An entry of the `files` matrix.
 */
export type FileLeg = typeof FileLegSchema.Type;

/**
 * Encodes the `files` matrix as the JSON the plan job sets as its output.
 */
export const encodeFileLegs = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(FileLegSchema)));

/**
 * A character an artifact's name keeps. GitHub refuses some of the others, and upper case is left out so that no two
 * names differ in it alone.
 */
const KEPT_CHARACTER = /[a-z0-9.-]/u;

/**
 * A text in the characters an artifact's name keeps, each other one as its code point between underscores, so that two
 * texts never become one.
 */
const escaped = (text: string) => {
  return pipe(
    Array.fromIterable(text),
    Array.map((character) => {
      if (KEPT_CHARACTER.test(character)) {
        return character;
      }

      // A character of a text always has a code point.
      const codePoint = Option.getOrElse(String.codePointAt(character, 0), Function.constant(0));

      return `_${codePoint.toString(16)}_`;
    }),
    Array.join(''),
  );
};

/**
 * The name of the workflow artifact of a target's files built on a runner. It says whose files they are, not which job
 * of the matrix built them, so a rerun of the whole run replaces an artifact by the one of the same files. `+` stands
 * between its parts, and in none of them.
 */
const artifactName = (target: string, runner: RunnerLabels) => {
  return `release-kit-files-${Array.join(Array.map([target, ...comparableLabels(runner)], escaped), '+')}`;
};

/**
 * The runner of its own a file of a release is built on, by the file's name at the release's version; none for a file
 * of the build job, and for one the configuration no longer names.
 */
const runnerOfName = (config: ReleaseConfig, { version, workspace }: FileRelease, name: string) => {
  return pipe(
    filesTargetOf(config, workspace),
    Option.flatMap(({ files }) => {
      return Array.findFirst(files, (file) => {
        return withVersion(file.name, version) === name;
      });
    }),
    Option.flatMap(runnerOf),
  );
};

/**
 * The `files` matrix of the releases a plan makes: an entry per target and runner that builds a file its release still
 * lacks, in a stable order; empty where the build job builds them all, which skips the job.
 */
export const fileLegs = (config: ReleaseConfig, releases: readonly FileRelease[]): readonly FileLeg[] => {
  return pipe(
    releases,
    Array.flatMap((release) => {
      const runners = Array.getSomes(
        Array.map(release.files, (name) => {
          return runnerOfName(config, release, name);
        }),
      );

      return Array.map(runners, (runner): FileLeg => {
        return {
          artifact: artifactName(release.workspace, runner),
          runner,
          target: release.workspace,
        };
      });
    }),
    Array.dedupeWith((left, right) => {
      return left.artifact === right.artifact;
    }),
    Array.sortWith(Struct.get('artifact'), Order.String),
  );
};

/**
 * The releases with only those of their files whose runner, by the file's name, passes.
 */
const withFilesWhere = (config: ReleaseConfig, releases: readonly FileRelease[], builds: Predicate.Predicate<Option.Option<RunnerLabels>>) => {
  return Array.map(releases, (release): FileRelease => {
    return Struct.assign(release, {
      files: Array.filter(release.files, (name) => {
        return builds(runnerOfName(config, release, name));
      }),
    });
  });
};

/**
 * The releases with the files the build job makes: those with no runner of their own.
 */
export const filesOfBuildJob = (config: ReleaseConfig, releases: readonly FileRelease[]) => {
  return withFilesWhere(config, releases, Option.isNone);
};

/**
 * The releases of a target with the files the job on a runner makes.
 */
export const filesOnRunner = (config: ReleaseConfig, releases: readonly FileRelease[], { runner, target }: Pick<FileLeg, 'runner' | 'target'>) => {
  const ofTarget = Array.filter(releases, ({ workspace }) => {
    return workspace === target;
  });

  return withFilesWhere(
    config,
    ofTarget,
    Option.exists((labels) => {
      return artifactName(target, labels) === artifactName(target, runner);
    }),
  );
};
