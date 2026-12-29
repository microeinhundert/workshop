import { assert } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { hermeticGit } from '@microeinhundert/git/testing';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Config, Duration, Effect, FileSystem, Function, Option, Path, pipe, Predicate, Record, Schema, Stream, String, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';
import { assertShown, configName, exampleText, writeFiles } from '#tests/helpers/example-files.ts';
import { answerText, SHOWN_HOME, shownText, type Workspace } from '#tests/helpers/example-output.ts';
import { commitAll, type ExampleRepository, exampleRepository } from '#tests/helpers/example-repository.ts';
import { ActionKind, type HookCall, type Step } from '#tests/helpers/example-steps.ts';

/**
 * How long a session may run: each step starts the command line, up to a second alone.
 */
export const SESSION_TIMEOUT = Duration.toMillis(Duration.minutes(1));

/**
 * How long one run of the command line may take: ten times what starting it takes alone, for a loaded machine.
 */
export const STEP_LIMIT = Duration.seconds(10);

/**
 * The exit code of a hook that refuses a call.
 */
const REFUSED = 2;

/**
 * A session a page shows the output of: the repository it starts in and its steps in order.
 */
export interface ExampleSession extends ExampleRepository {
  /**
   * What the session shows, as the title of its test.
   */
  readonly name: string;
  readonly steps: readonly Step[];
}

/**
 * What a step ended with: its exit code and what a reader sees of it.
 */
interface StepRun {
  readonly exitCode: number;
  readonly printed: string;
}

/**
 * Writes a hook call's payload as the JSON Claude Code sends.
 */
const encodePayload = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The payload of a hook call in the repository.
 */
const payloadOf = Effect.fn('payloadOf')(function* ({ home, root }: Workspace, { event, fields, folder }: HookCall) {
  const path = yield* Path.Path;

  return yield* encodePayload({
    cwd: path.join(root, folder),
    hook_event_name: event,
    session_id: 'session-1',
    transcript_path: path.join(home, 'transcript.jsonl'),
    ...fields(root),
  });
});

/**
 * The environment the command line runs in: nothing of the session or the repository the
 * tests themselves run in, and the repository's `node_modules/.bin` first on the `PATH`,
 * so that a program a case writes there, such as a stand-in `gh`, is the one that runs.
 */
const kitEnvironment = Effect.fn('kitEnvironment')(function* ({ home, root }: Workspace) {
  const path = yield* Path.Path;
  const programs = yield* Config.String('PATH').pipe(Config.withDefault(''));

  return {
    CLAUDE_CONFIG_DIR: undefined,
    CLAUDE_PLUGIN_ROOT: undefined,
    CLAUDE_PROJECT_DIR: root,
    FORCE_COLOR: undefined,
    GH_HOST: undefined,
    GH_REPO: undefined,
    HARNESS_ALLOW_ENV_SKEW: undefined,
    HARNESS_KIT_DEBUG: undefined,
    HARNESS_KIT_GATE_DIR: path.join(home, 'gates'),
    HOME: home,
    MICROEINHUNDERT_SOURCE: undefined,
    NO_COLOR: '1',
    NODE_V8_COVERAGE: undefined,
    PATH: `${path.join(root, 'node_modules', '.bin')}:${programs}`,
  };
});

/**
 * A run of `harness-kit`: its arguments, the hook call on its standard input, if
 * any, and the line of a shell it runs through, whose `"$@"` it is.
 */
interface KitRun {
  readonly args: readonly string[];
  readonly call: Option.Option<HookCall>;
  readonly line: string;
}

/**
 * Runs `harness-kit` in the repository, with the environment of the given step.
 */
const runKit = Effect.fn('runKit')(function* (workspace: Workspace, step: Step, { args, call, line }: KitRun) {
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const env = yield* kitEnvironment(workspace);

  const payload = yield* Option.match(call, {
    onNone: Function.constant(Effect.succeed('')),
    onSome: (given) => {
      return payloadOf(workspace, given);
    },
  });

  return yield* runProcess(
    ChildProcess.make('sh', ['-c', line, 'sh', 'node', path.join(dist, 'cli.mjs'), ...args], {
      cwd: workspace.root,
      env: Struct.assign(env, step.environment ?? {}),
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: Stream.encodeText(Stream.make(payload)),
    }),
  ).pipe(hermeticGit, inRealTime(`harness-kit ${Array.join(args, ' ')}`, STEP_LIMIT));
});

/**
 * Runs a command of a person, who sees both of its streams in the
 * order it wrote them, which only one pipe for both keeps.
 */
const runCommand = Effect.fn('runCommand')(function* (workspace: Workspace, step: Step, { args, call }: Omit<KitRun, 'line'>) {
  const { exitCode, stdout } = yield* runKit(workspace, step, {
    args,
    call,
    line: 'exec "$@" 2>&1',
  });

  const run: StepRun = {
    exitCode,
    printed: stdout,
  };

  return run;
});

/**
 * Makes a hook call, of which Claude Code hands the agent the standard
 * error of a refusal alone, and the parts of a JSON answer otherwise.
 */
const callHook = Effect.fn('callHook')(function* (workspace: Workspace, step: Step, call: HookCall) {
  const { exitCode, stderr, stdout } = yield* runKit(workspace, step, {
    args: ['hook', call.event],
    call: Option.some(call),
    line: 'exec "$@"',
  });

  const run: StepRun = {
    exitCode,
    printed: exitCode === REFUSED ? stderr : answerText(stdout),
  };

  return run;
});

/**
 * Reads the lines the session's hook calls wrote into its debug log.
 */
const readLog = Effect.fn('readLog')(function* ({ root }: Workspace) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(root, '.git', 'harness-kit', 'session-1', 'debug');
  const files = yield* fileSystem.readDirectory(folder);

  const texts = yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.readFileString(path.join(folder, file));
    },
    {
      concurrency: 1,
    },
  );

  const run: StepRun = {
    exitCode: 0,
    printed: Array.join(texts, ''),
  };

  return run;
});

/**
 * Does what a step has done before it runs: its files, its configuration and its commits.
 */
const prepareStep = Effect.fn('prepareStep')(function* ({ home, root }: Workspace, { commits, config, writes }: Step) {
  const path = yield* Path.Path;

  const written = Record.mapEntries(writes ?? {}, (text, file) => {
    const place = path.relative(root, path.resolve(root, pipe(file, String.replace(SHOWN_HOME, home))));

    return [place, pipe(text, String.replaceAll(SHOWN_HOME, home))];
  });

  if (Predicate.isNotUndefined(config)) {
    const text = yield* exampleText(config);

    yield* writeFiles(root, {
      [configName(config)]: text,
    });
  }

  yield* writeFiles(root, written);
  yield* commitAll(root, commits ?? []);
});

/**
 * Runs a step and holds its output to the file a page shows, if one does.
 */
const assertStep = Effect.fn('assertStep')(function* (workspace: Workspace, step: Step) {
  yield* prepareStep(workspace, step);

  const { exitCode, printed } = yield* ActionKind.$match(step.action, {
    Command: (run) => {
      return runCommand(workspace, step, run);
    },
    Hook: ({ call }) => {
      return callHook(workspace, step, call);
    },
    Log: () => {
      return readLog(workspace);
    },
  });

  if (Predicate.isNotUndefined(step.shown)) {
    yield* assertShown(step.shown.output, shownText(workspace, printed));

    assert.strictEqual(exitCode, step.shown.exitCode, printed);
  }
});

/**
 * Runs a session in a repository of its own and holds each output a page shows to what the step printed.
 */
export const assertSession = Effect.fn('assertSession')(function* (session: ExampleSession) {
  const workspace = yield* exampleRepository(session);

  yield* Effect.forEach(
    session.steps,
    (step) => {
      return assertStep(workspace, step);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
