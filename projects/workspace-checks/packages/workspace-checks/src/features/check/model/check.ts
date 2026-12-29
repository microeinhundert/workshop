// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import type { Workspace } from '@microeinhundert/workspaces';
import { type Effect, type FileSystem, type Path, Predicate, Schema, Struct } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import type { RepositoryDescription } from '#src/features/config/model/repository-description.ts';
import type { TextFile } from '#src/shared/model/text-file.ts';

/**
 * The id of a Check, unique in its configuration: it names the Check in messages, in an `extend` and in the baseline.
 */
export const CheckIdSchema = Schema.NonEmptyString.annotate({
  description: 'The id of the Check, unique in the configuration; an entry of a configuration that `extend`s another one with the id of one of its Checks tightens that Check.',
  examples: ['broken-link'],
}).pipe(Schema.brand('CheckId'));

/**
 * The id of a Check.
 */
export type CheckId = typeof CheckIdSchema.Type;

/**
 * Something a Check found wrong with the repository: the entry whose
 * Check found it, what the baseline records of it and how to fix it.
 */
export const ViolationSchema = Schema.Struct({
  entry: CheckIdSchema.annotate({
    description: 'The id of the entry whose Check found the Violation.',
  }),
  fix: Schema.String.annotate({
    description: "How to fix it: the Check's own fix, or the entry's `hint` with its placeholders filled, with its `ruleDoc` named after it.",
  }),
  message: Schema.String.annotate({
    description: 'What is wrong, naming the file, the lines and where the text belongs.',
  }),
  subject: Schema.String.annotate({
    description: 'What the baseline records of it: a folder, a file, or a file and the name it holds; never a line number, so an unrelated edit does not change it.',
  }),
});

/**
 * Something a Check found wrong with the repository.
 */
export type Violation = typeof ViolationSchema.Type;

/**
 * A Violation as a Check reports it, before the run names the entry it belongs to.
 */
export const FindingSchema = ViolationSchema.mapFields(Struct.omit(['entry']));

/**
 * A Violation as a Check reports it.
 */
export type Finding = typeof FindingSchema.Type;

/**
 * The services a Check may use in its `run`: processes, files and paths.
 */
export type CheckServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path;

/**
 * What a run reads of the repository once and gives every Check, so that no Check lists it again.
 */
export interface CheckContext {
  /**
   * The path, relative to the root, of the baseline the run compares its Violations with, whether or not it exists.
   */
  readonly baselineFile: string;
  /**
   * The paths, relative to the root, of the configuration files of the `extend` chain, the extending file first: the
   * file a Violation's fix points at when the fix is a change to the configuration.
   */
  readonly configFiles: readonly string[];
  /**
   * What the configuration says about the repository, its defaults applied.
   */
  readonly description: RepositoryDescription;
  /**
   * The text files git tracks, staged additions included, and those it neither tracks nor ignores,
   * with their text: no binary file, no symbolic link, and neither the configuration files of the
   * `extend` chain nor the baseline, which name the projects and the retired names by design.
   */
  readonly files: readonly TextFile[];
  /**
   * The names of the projects, the folders directly below the layout's projects
   * folder that hold a tracked file; none for a repository without projects.
   */
  readonly projects: readonly string[];
  /**
   * The repository root, absolute.
   */
  readonly root: string;
  /**
   * The paths, relative to the root, of every regular file git tracks, staged additions included.
   */
  readonly trackedPaths: readonly string[];
  /**
   * The paths, relative to the root, of every file git neither tracks nor ignores.
   */
  readonly untrackedPaths: readonly string[];
  /**
   * The workspaces the root `package.json`'s `workspaces` globs find, sorted by folder.
   */
  readonly workspaces: readonly Workspace[];
}

/**
 * How a Check finds what is wrong with the repository: from the run's context to an Effect of its findings.
 */
export type CheckRun = (context: CheckContext) => Effect.Effect<readonly Finding[], Error, CheckServices>;

/**
 * Whether a value is a Check's `run`: any function, since a function's type cannot be checked when it runs.
 */
const isCheckRun = (value: unknown): value is CheckRun => {
  return Predicate.isFunction(value);
};

/**
 * A Check: an id and how it finds what is wrong with the repository. A constructor builds one from an entry, and a
 * TypeScript configuration may place one written in code in its `checks` beside the entries.
 */
export const CheckSchema = Schema.Struct({
  id: CheckIdSchema,
  run: Schema.declare(isCheckRun, {
    title: "a function from the check context to an Effect of the Check's findings",
  }).annotateKey({
    description: "The function that checks the repository: it takes the check context and returns an Effect of the Check's findings.",
  }),
});

/**
 * A Check.
 */
export type Check = typeof CheckSchema.Type;
