import { Array, Effect, FileSystem, Function, Option, Order, Path, pipe, Schema, String, Tuple } from 'effect';

import { repositoryPath, repositoryText } from '#tests/helpers/repository-files.ts';

/**
 * Reads the root `package.json` as far as its `check` script.
 */
const decodeRootManifest = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      scripts: Schema.Struct({
        check: Schema.String,
      }),
    }),
  ),
);

/**
 * The text of a workflow in the repository's workflows folder.
 */
export const workflowText = Effect.fnUntraced(function* (name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const workflows = yield* repositoryPath('.github/workflows');

  return yield* fileSystem.readFileString(path.join(workflows, name));
});

/**
 * The text of every workflow in the repository's workflows folder, each with its file name.
 */
export const workflowTexts = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* repositoryPath('.github/workflows');
  const names = yield* fileSystem.readDirectory(folder);
  const workflows = pipe(names, Array.filter(String.endsWith('.yml')), Array.sort(Order.String));

  return yield* Effect.forEach(
    workflows,
    (name) => {
      return Effect.map(workflowText(name), (text) => {
        return Tuple.make(name, text);
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The root `package.json`'s `check` script, the command line `npm run check` runs.
 */
export const rootCheckScript = Effect.gen(function* () {
  const manifest = yield* Effect.flatMap(repositoryText('package.json'), decodeRootManifest);

  return manifest.scripts.check;
});

/**
 * The text of one job of a workflow, from its key to the next job's.
 */
export const job = (workflow: string, name: string) => {
  return pipe(
    workflow,
    String.split(`\n  ${name}:\n`),
    Array.get(1),
    Option.map((rest) => {
      return pipe(rest, String.split(/\n {2}\w[\w-]*:\n/u), Array.headNonEmpty);
    }),
    Option.getOrElse(Function.constant('')),
  );
};

/**
 * The named groups of a regular expression's match on a line, when it matches.
 */
export const lineGroups = (line: string, pattern: RegExp) => {
  return pipe(
    line,
    String.match(pattern),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
  );
};

/**
 * The names of a workflow's jobs, in the order it declares them.
 */
export const jobNames = (workflow: string): readonly string[] => {
  const jobs = pipe(workflow, String.split('\njobs:\n'), Array.get(1), Option.getOrElse(Function.constant('')));

  return Array.flatMap(String.split(jobs, '\n'), (line) => {
    return pipe(
      lineGroups(line, /^ {2}(?<name>[\w-]+):$/u),
      Option.flatMapNullishOr(({ name }) => {
        return name;
      }),
      Option.toArray,
    );
  });
};
