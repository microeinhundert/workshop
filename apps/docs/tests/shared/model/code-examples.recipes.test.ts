import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess, unindent } from '@studio/effect-kit';
import { Array, Duration, Effect, FileSystem, Function, Option, Path, pipe, Record, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/generated-pages.ts';
import { CONTENT_FOLDER } from '#tests/helpers/docs-files.ts';

/**
 * How long the case may run: a few git commands and hook runs per recipe.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * The folder a recipe page names as the project, which stands for the temporary repository the case works in.
 */
const PAGE_PROJECT = '/work/shop';

/**
 * The fields of a hook call's payload, by Claude Code's names.
 */
type HookFields = { readonly [Name in string]: Schema.Json };

/**
 * Files of a repository, by their path in it.
 */
type RepositoryFiles = { readonly [File in string]: string };

/**
 * A step of a session in the recipe's repository: a hook event and the call's fields beyond the session's own, for the
 * repository's folder.
 */
interface HookStep {
  readonly event: 'PostToolUse' | 'PreToolUse' | 'Stop';
  readonly fields: (folder: string) => HookFields;
}

/**
 * A recipe whose message needs a real repository: its page and configuration, the files and branch the repository
 * holds, the hook calls of the session, and what the agent reads after the last one, as the page quotes it.
 */
interface RepositoryRecipe {
  readonly branch: string;
  readonly config: string;
  readonly files: RepositoryFiles;
  readonly page: string;
  readonly steps: readonly HookStep[];
  readonly text: string;
}

/**
 * A Bash call of the given command.
 */
const bash = (command: string): HookStep => {
  return {
    event: 'PreToolUse',
    fields: Function.constant({
      tool_input: {
        command,
      },
      tool_name: 'Bash',
    }),
  };
};

/**
 * An edit of the given file of the project, after it ran.
 */
const edited = (file: string): HookStep => {
  return {
    event: 'PostToolUse',
    fields: (folder) => {
      return {
        tool_input: {
          file_path: `${folder}/${file}`,
        },
        tool_name: 'Edit',
        tool_response: {},
      };
    },
  };
};

/**
 * The agent ending its turn.
 */
const STOP: HookStep = {
  event: 'Stop',
  fields: Function.constant({
    stop_hook_active: false,
  }),
};

/**
 * A lint script that finds one problem, as ESLint reports it.
 */
const FAILING_LINT = unindent`
  console.log("src/cart.ts\\n  1:7  error  'total' is assigned a value but never used  no-unused-vars\\n\\n✖ 1 problem (1 error, 0 warnings)");
  process.exit(1);
`;

/**
 * The recipes whose message the case checks in a real repository: the stop and edit checks, and the git guards, which
 * ask the repository with git itself.
 */
const RECIPES: readonly RepositoryRecipe[] = [
  {
    branch: 'feat/shop-142-cart',
    config: 'recipes/lint-before-stop.config.ts',
    files: {
      'lint.mjs': FAILING_LINT,
      'node_modules/.bin/eslint': '',
      'package.json': '{ "name": "shop", "private": true, "scripts": { "lint": "node lint.mjs" } }\n',
      'src/cart.ts': 'const total = 1;\n',
    },
    page: 'recipes/lint-before-stop.mdx',
    steps: [edited('src/cart.ts'), STOP],
    text: unindent`
      \`npm run --silent lint\` failed (exit 1). Fix these issues:

      src/cart.ts
        1:7  error  'total' is assigned a value but never used  no-unused-vars

      ✖ 1 problem (1 error, 0 warnings)

      The full output is in /work/shop/.git/harness-kit/session-1/stop-output/lint.log.
      Fix: Fix these issues, then end the turn again; \`npm run --silent lint\` in /work/shop checks them.
    `,
  },
  {
    branch: 'feat/shop-142-cart',
    config: 'recipes/format.config.ts',
    files: {
      'src/cart.ts': 'const total=1\n',
    },
    page: 'recipes/format-edited-files.mdx',
    steps: [edited('src/cart.ts')],
    text: 'format-on-edit: node_modules/.bin/prettier is missing, so the edited file was not formatted; run `npm ci`; a fresh worktree has no node_modules.',
  },
  {
    branch: 'feature/checkout',
    config: 'recipes/issue-keys.config.ts',
    files: {},
    page: 'recipes/issue-keys.mdx',
    steps: [bash('git commit -m "Add the checkout"')],
    text: 'Blocked: the branch name feature/checkout does not follow <task type>/<issue key>-<slug>: its prefix feature is not a task type (feat, fix, chore).\nFix: Rename the branch while it has no commits of its own: git branch -m <task type>/<issue key>-<slug>, then commit as a separate command.',
  },
];

/**
 * The block of a stop or an edit check, which Claude Code reads from standard output as JSON.
 */
const decodeBlock = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      reason: Schema.String,
    }),
  ),
);

/**
 * Writes a hook call's payload as the JSON Claude Code sends.
 */
const encodePayload = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Runs a command in the given folder and fails the case unless it succeeds.
 */
const runIn = Effect.fn('runIn')(function* (folder: string, command: string, args: readonly string[]) {
  const run = yield* runProcess(
    ChildProcess.make(command, args, {
      cwd: folder,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(run.exitCode, 0, `${command} ${Array.join(args, ' ')}: ${run.stderr}`);

  return run;
});

/**
 * A repository like the reader's: a first commit on `main`, an `origin` whose `HEAD` names it as the default branch
 * (the git guards tell shared branches by it), and the recipe's branch and files.
 */
const recipeRepository = Effect.fn('recipeRepository')(function* (recipe: RepositoryRecipe) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const identity = ['-c', 'user.email=docs@example.com', '-c', 'user.name=Docs'];

  yield* runIn(folder, 'git', ['init', '--quiet', '--initial-branch', 'main']);
  yield* runIn(folder, 'git', [...identity, 'commit', '--quiet', '--allow-empty', '--message', 'Start']);
  yield* runIn(folder, 'git', ['remote', 'add', 'origin', 'https://example.invalid/shop.git']);
  yield* runIn(folder, 'git', ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  yield* runIn(folder, 'git', ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main']);
  yield* runIn(folder, 'git', ['switch', '--quiet', '--create', recipe.branch]);

  yield* Effect.forEach(
    Record.toEntries(recipe.files),
    Effect.fnUntraced(function* ([file, text]: readonly [string, string]) {
      yield* fileSystem.makeDirectory(path.dirname(path.join(folder, file)), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(folder, file), text);
    }),
    {
      concurrency: 1,
    },
  );

  return yield* fileSystem.realPath(folder);
});

/**
 * What the agent reads after a hook call in the given folder, with the folder named as the page names it: the reason
 * of a block, or what the hook wrote.
 */
const runStep = Effect.fn('runStep')(function* (folder: string, config: string, step: HookStep) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const payload = path.join(folder, '.git', 'payload.json');

  const text = yield* encodePayload({
    ...step.fields(folder),
    cwd: folder,
    hook_event_name: step.event,
    session_id: 'session-1',
    transcript_path: path.join(folder, '.git', 'transcript.jsonl'),
  });

  yield* fileSystem.writeFileString(payload, text);

  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', 'node "$0" hook "$1" --config "$2" < "$3"', path.join(dist, 'cli.mjs'), step.event, path.resolve('examples', config), payload], {
      cwd: folder,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  const written = pipe(
    decodeBlock(run.stdout),
    Option.map((block) => {
      return block.reason;
    }),
    Option.getOrElse(() => {
      return String.concat(run.stdout, run.stderr);
    }),
  );

  return pipe(written, String.replaceAll(folder, PAGE_PROJECT));
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('What the recipes say the agent reads in a repository', (it) => {
  it.effect(
    'is what the hook writes for the session, from the configuration the recipe shows',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const problems = yield* Effect.forEach(
          RECIPES,
          Effect.fnUntraced(function* (recipe: RepositoryRecipe) {
            const folder = yield* recipeRepository(recipe);

            const written = yield* Effect.forEach(
              recipe.steps,
              (step) => {
                return runStep(folder, recipe.config, step);
              },
              {
                concurrency: 1,
              },
            );

            const last = pipe(Array.last(written), Option.getOrElse(Function.constant('')));
            const page = yield* fileSystem.readFileString(path.join(CONTENT_FOLDER, recipe.page));

            return [
              ...Array.filter([`${recipe.config} answers with: ${last}`], () => {
                return !pipe(last, String.includes(recipe.text));
              }),
              ...Array.filter([`${recipe.page} does not quote: ${recipe.text}`], () => {
                return !pipe(page, String.includes(recipe.text));
              }),
            ];
          }),
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    CASE_TIMEOUT,
  );
});
