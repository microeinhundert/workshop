import { assert } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import type { FileTree } from '@microeinhundert/test-kit';
import { Array, Effect, type FileSystem, Function, Option, type Path, pipe, type PlatformError, Predicate, type Schema, String } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import type { ExampleEnvironment } from '#tests/helpers/example-command.ts';
import { exampleText } from '#tests/helpers/example-repository.ts';
import { exampleWorld, type ExampleWorld, type JobRun } from '#tests/helpers/example-world.ts';

/**
 * A step between the start of an example's repository and its command, such as a branch with a change on it.
 */
export type Preparation = (root: string) => Effect.Effect<unknown, PlatformError.PlatformError | Schema.SchemaError, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path>;

/**
 * What a job prints, as its log shows a failure: without the plan, and
 * without the annotation, which says the failure again.
 */
const logged = ({ printed }: JobRun) => {
  return pipe(
    printed,
    String.split('\n'),
    Array.filter((line) => {
      return !/^(?:::|\{)/u.test(line);
    }),
    Array.join('\n'),
  );
};

/**
 * What GitHub shows on the run of a job: the message of each annotation.
 */
const annotated = ({ printed }: JobRun) => {
  return pipe(printed, String.match(/(?<=^::(?:error|notice|warning) title=release-kit::).*$/gmu), Option.getOrElse(Function.constant<readonly string[]>([])), Array.join('\n'));
};

/**
 * The parts of a job's run a page can show.
 */
const JOB_PARTS = LookupTable.make({
  annotations: annotated,
  log: logged,
  summary: ({ summary }: JobRun) => {
    return summary;
  },
});

/**
 * An output a page shows, and the command that gives it.
 */
export interface ShownExample {
  readonly args: readonly string[];
  readonly before?: Preparation;
  /**
   * The file of `examples/` that is the command's configuration.
   */
  readonly config: string;
  /**
   * Where the configuration lies in the repository, `release.config.ts` where left out.
   */
  readonly configFile?: string;
  readonly environment?: ExampleEnvironment;
  /**
   * The code the command exits with, 0 where left out.
   */
  readonly exitCode?: number;
  /**
   * The file of `examples/` that holds the output.
   */
  readonly file: string;
  /**
   * The part of a job's run the page shows; where left out, a person runs the command and the page shows all it prints.
   */
  readonly job?: 'annotations' | 'log' | 'summary';
  readonly world?: Partial<ExampleWorld>;
}

/**
 * Asserts that a text is that of an example's file, but for how many empty lines stand around and in it.
 */
export const assertShows = Effect.fnUntraced(function* (text: string, file: string) {
  const expected = yield* exampleText(file);

  assert.strictEqual(`${pipe(text, String.trim, String.replaceAll(/\n{3,}/gu, '\n\n'))}\n`, expected);
});

/**
 * The world of an example with its configuration in place and everything before its command done.
 */
export const preparedWorld = Effect.fnUntraced(function* ({ before = Function.constant(Effect.void), config, configFile = 'release.config.ts', world = {} }: Pick<ShownExample, 'before' | 'config' | 'configFile' | 'world'>) {
  const configuration = yield* exampleText(config);

  const files: FileTree = {
    [configFile]: configuration,
    ...world.files,
  };

  const prepared = yield* exampleWorld({
    ...world,
    files,
  });

  yield* before(prepared.root);

  return prepared;
});

/**
 * A configuration of the guides with one text in it replaced, which makes it wrong.
 */
export const brokenConfig = Effect.fnUntraced(function* (config: string, from: string, to: string) {
  const text = yield* exampleText(config);

  return pipe(text, String.replace(from, to));
});

/**
 * Runs the command of an example, and gives its exit code and the part of its output the page shows.
 */
const runShown = Effect.fnUntraced(function* (example: ShownExample) {
  const { args, environment, job } = example;
  const world = yield* preparedWorld(example);

  if (Predicate.isUndefined(job)) {
    return yield* world.run(args, environment);
  }

  const ran = yield* world.job(args, environment);
  const part = JOB_PARTS.get(job);

  return {
    exitCode: ran.exitCode,
    printed: part(ran),
  };
});

/**
 * Runs an example and asserts that its page shows what it gives.
 */
export const assertExample = Effect.fnUntraced(function* (example: ShownExample) {
  const { exitCode, printed } = yield* runShown(example);

  yield* assertShows(printed, example.file);
  assert.strictEqual(exitCode, example.exitCode ?? 0);
});

/**
 * An example of the pull request release-kit opens, with its title.
 */
export interface ShownPullRequest extends Pick<ShownExample, 'before' | 'config' | 'configFile' | 'file' | 'world'> {
  readonly title: string;
}

/**
 * Has release-kit open its pull request and asserts that the page shows its title and body.
 */
export const assertPullRequest = Effect.fnUntraced(function* (example: ShownPullRequest) {
  const { configFile = 'release.config.ts', file, title } = example;
  const world = yield* preparedWorld(example);

  const ran = yield* world.job(['release-pr', '--config', configFile]);

  assert.strictEqual(ran.exitCode, 0, ran.printed);

  const opened = yield* world.pullRequest;

  yield* assertShows(opened.body, file);
  assert.strictEqual(opened.title, title);
});
