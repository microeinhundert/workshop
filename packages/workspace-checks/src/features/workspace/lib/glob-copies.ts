import type { Repository } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Path, pipe, Predicate, Record, Result, String, Tuple } from 'effect';

import { type Action, decodeAction, type WorkflowStep } from '#src/features/workflows/model/workflow.ts';

/**
 * The action that installs the workspace, relative to the repository root: its cache steps list a `node_modules` path
 * per workspace glob.
 */
const INSTALL_ACTION = '.github/actions/install/action.yml';

/**
 * The root scripts that format the files the workspaces do not own: each negates the folder of every workspace glob.
 */
const FORMAT_SCRIPTS = ['fmt:root', 'fmt:root:check'];

/**
 * The start of a glob or a format argument that takes folders out.
 */
const NEGATION = '!';

/**
 * The path every cache step lists besides the workspaces': the root's own `node_modules`.
 */
const ROOT_MODULES = 'node_modules';

/**
 * A workspace glob and the entry a copy of it must hold.
 */
type Expected = readonly [glob: string, entry: string];

/**
 * The workspace globs that name folders, without the negated ones.
 */
const includedGlobs = (globs: readonly string[]): readonly string[] => {
  return Array.filter(globs, Predicate.not(String.startsWith(NEGATION)));
};

/**
 * The `node_modules` folder a workspace glob names, as a cache path (`packages/*` is `packages/*\/node_modules`).
 */
const cachePathOf = (glob: string): Expected => {
  return Tuple.make(glob, `${glob}/node_modules`);
};

/**
 * The format negation that leaves out the folders a workspace glob names (`packages/*` is `!packages/**`, the files in
 * the folder and below it).
 */
const negationOf = (glob: string): Expected => {
  if (pipe(glob, String.endsWith('/*'))) {
    return Tuple.make(glob, String.concat(NEGATION, pipe(glob, String.replace(/\/\*$/u, '/**'))));
  }

  return Tuple.make(glob, pipe(NEGATION, String.concat(glob), String.concat('/**')));
};

/**
 * A copy of the workspace globs, as a line of the report names it: where it is and what kind of entry it holds.
 */
interface Copy {
  readonly noun: string;
  readonly where: string;
}

/**
 * What a copy of the globs lacks and what it has that no glob names, each as a line of the report that names the copy
 * (`where`) and the kind of entry (`noun`) it holds.
 */
const differences = (expected: readonly Expected[], actual: readonly string[], { noun, where }: Copy): readonly string[] => {
  const lacking = Array.filter(expected, ([, entry]) => {
    return !Array.contains(actual, entry);
  });

  const extra = Array.filter(actual, (entry) => {
    return !Array.some(expected, ([, wanted]) => {
      return wanted === entry;
    });
  });

  return [
    ...Array.map(lacking, ([glob, entry]) => {
      return `${where} lacks the ${noun} ${entry}, which the workspace glob ${glob} names`;
    }),
    ...Array.map(extra, (entry) => {
      return `${where} has the ${noun} ${entry}, which no workspace glob names`;
    }),
  ];
};

/**
 * The paths a cache step lists, one per line, without the root's own `node_modules`.
 */
const cachePathsOf = (step: WorkflowStep): readonly string[] => {
  const lines = pipe(Option.fromNullishOr(step.with?.path), Option.map(String.split('\n')), Option.getOrElse(Array.empty<string>));

  return Array.filterMap(lines, (line) => {
    const path = String.trim(line);

    if (path === ROOT_MODULES || !String.isNonEmpty(path)) {
      return Result.failVoid;
    }

    return Result.succeed(path);
  });
};

/**
 * What a step's `uses:` names without its version: `actions/cache/restore` for `actions/cache/restore@<commit>`.
 */
const actionOf = (step: WorkflowStep): string => {
  return pipe(step.uses ?? '', String.split('@'), Array.headNonEmpty);
};

/**
 * The cache paths of the install action's steps against the workspace globs: every glob's `node_modules` folder is cached
 * by each restore and save step, and nothing else but the root's, so a workspace added to the root manifest's `workspaces`
 * is installed from the cache too. Each difference names the step and the entry.
 */
export const installCachePathMismatches = (globs: readonly string[], action: Action): readonly string[] => {
  const expected = Array.map(includedGlobs(globs), cachePathOf);

  return Array.flatMap(action.runs.steps ?? [], (step, index) => {
    if (!pipe(actionOf(step), String.startsWith('actions/cache/'))) {
      return [];
    }

    return differences(expected, cachePathsOf(step), {
      noun: 'cache path',
      where: `the install action’s step ${index + 1} (${actionOf(step)})`,
    });
  });
};

/**
 * The arguments of a format command that negate folders (`'!apps/**'`), with their quotes taken off.
 */
const negationsOf = (command: string): readonly string[] => {
  const words = pipe(command, String.split(' '), Array.map(String.replaceAll("'", '')));

  return Array.filter(words, String.startsWith(NEGATION));
};

/**
 * The negations of the root format scripts against the workspace globs: each script leaves out the folder of every glob,
 * so the files the workspaces own are formatted by their own package, never twice. Each difference names the script and
 * the entry, and a script the root manifest lacks is named.
 */
export const formatNegationMismatches = (globs: readonly string[], scripts: { readonly [script in string]: string }): readonly string[] => {
  const expected = Array.map(includedGlobs(globs), negationOf);

  return Array.flatMap(FORMAT_SCRIPTS, (script) => {
    const command = Record.get(scripts, script);

    if (Option.isNone(command)) {
      return [`the root manifest has no script ${script}`];
    }

    return differences(expected, negationsOf(command.value), {
      noun: 'negation',
      where: `the root script ${script}`,
    });
  });
};

/**
 * The places that repeat the workspace globs, read against the repository's `workspaces`: the install action's cache paths
 * and the negations of the root format scripts, as the lines of what differs.
 */
export const repositoryGlobCopyMismatches = Effect.fn('repositoryGlobCopyMismatches')(function* (repository: Repository) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(repository.root, INSTALL_ACTION));
  const action = yield* decodeAction(text);

  return [...installCachePathMismatches(repository.globs, action), ...formatNegationMismatches(repository.globs, repository.manifest.scripts ?? {})];
});
