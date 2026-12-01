import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { runProcess, unindent } from '@studio/effect-kit';
import { Array, Console, Duration, Effect, FileSystem, HashSet, Number, Option, Path, Record, Schema, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { type HookEvent, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { HOOK_NODE_OPTIONS } from '#src/features/settings/model/hook-settings.ts';
import { hookInputOf, hookPayloadOf, postToolUseEdit, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

import type { FunctionRange } from './chunk-syntax.ts';
import { executedFunctions, withCompileHints } from './compile-hints.ts';
import type { DeclarationPlacement } from './hoisted-declarations.ts';
import { chunksInImportCycles, staticImports } from './import-cycles.ts';

/**
 * A step of applying the compile hints failed: a run of the bin, or reading or writing a file of the bundle.
 */
export class CompileHintsFailed extends Schema.TaggedError<
  CompileHintsFailed,
  {
    readonly brand: unique symbol;
  }
>()('CompileHintsFailed', {
  message: Schema.String,
}) {}

/**
 * How long a run of the bin may take to stop once interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * The configuration the bin answers the profiled hooks with: a custom Policy in TypeScript that imports the kit and its
 * Effect, as a project's own Policies do, and a built-in command table for the verifier, beside the built-ins on by
 * default (`self-protection`, `hook-bypass`).
 */
const PROFILED_CONFIG = unindent`
  import { DecisionSchema, defineConfig, type HookInput } from '@studio/harness-kit';
  import { Duration, Effect, Option } from '@studio/harness-kit/effect';

  const pushes = (input: HookInput): boolean => {
    return input._tag === 'PreToolUse' && Option.exists(input.toolInput.command, (command) => command.startsWith('git push'));
  };

  export default defineConfig({
    policies: [
      {
        events: ['PreToolUse'],
        failMode: 'closed',
        id: 'no-push',
        run: (input: HookInput) => {
          if (pushes(input)) {
            return Effect.succeed(DecisionSchema.cases.Deny.make({ fix: 'Open a pull request instead.', reason: 'Pushing is not allowed here.' }));
          }

          return Effect.succeed(DecisionSchema.cases.Allow.make({}));
        },
        timeout: Duration.seconds(1),
        tools: ['Bash'],
      },
      {
        id: 'verifier-commands',
        options: {
          agentTypes: ['verifier'],
          allow: ['npm run test', 'git status'],
          default: 'deny',
          denyWrites: true,
          message: 'The verifier only runs the checks.',
        },
        use: 'command-policy',
      },
    ],
  });
`;

/**
 * A hook call the bin answers while its coverage is recorded: its event and the call.
 */
interface ProfiledCall {
  readonly event: HookEvent;
  readonly input: HookInput;
}

/**
 * The hook calls profiled: a prompt, a Bash call of the main agent and one of the verifier, and an edit.
 */
const PROFILED_CALLS: readonly ProfiledCall[] = [
  {
    event: 'UserPromptSubmit',
    input: hookInputOf('UserPromptSubmit'),
  },
  {
    event: 'PreToolUse',
    input: preToolUse('git status'),
  },
  {
    event: 'PreToolUse',
    input: HookInputSchema.cases.PreToolUse.make({
      ...preToolUse('npm run test -- --filter=@studio/site'),
      agentType: Option.some('verifier'),
    }),
  },
  {
    event: 'PostToolUse',
    input: postToolUseEdit('README.md'),
  },
];

/**
 * A project whose hooks run the package's bundle: the profiled configuration, and `@studio/harness-kit` linked to the
 * package folder, so the configuration loads the same bundle as the bin.
 */
const profiledProject = Effect.fn('profiledProject')(function* (packageRoot: string, project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.join(project, 'node_modules', '@studio'), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(project, 'harness.config.ts'), PROFILED_CONFIG);
  yield* fileSystem.symlink(packageRoot, path.join(project, 'node_modules', '@studio', 'harness-kit'));

  return project;
});

/**
 * Where the profiled hooks run: the package folder, the project and the folder Node writes each run's coverage into.
 */
interface Profile {
  readonly coverage: string;
  readonly packageRoot: string;
  readonly project: string;
}

/**
 * Runs the bundled bin on a hook call in the project, as a hook configuration does, with Node writing the coverage of
 * the run, and without the compile cache, which would otherwise keep the code of chunks about to change; fails unless
 * the bin answers with exit 0.
 */
const profiledRun = Effect.fn('profiledRun')(function* (profile: Profile, call: ProfiledCall) {
  const path = yield* Path.Path;
  const payload = yield* hookPayloadOf(call.input);

  const ended = yield* runProcess(
    ChildProcess.make('node', [...HOOK_NODE_OPTIONS, path.join(profile.packageRoot, 'dist', 'cli.mjs'), 'hook', call.event], {
      cwd: profile.project,
      env: {
        CLAUDE_PROJECT_DIR: profile.project,
        NODE_DISABLE_COMPILE_CACHE: '1',
        NODE_V8_COVERAGE: profile.coverage,
      },
      extendEnv: true,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: Stream.encodeText(Stream.make(payload)),
    }),
  ).pipe(
    Effect.mapError((error) => {
      return CompileHintsFailed.make({
        message: `The bundled bin could not run on a ${call.event} call: ${error.message}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    return yield* CompileHintsFailed.make({
      message: `The bundled bin exited ${ended.exitCode} on a ${call.event} call:\n${ended.stderr}`,
    });
  }

  return ended;
});

/**
 * The coverage files the profiled runs wrote, as text.
 */
const coverageTexts = Effect.fn('coverageTexts')(function* (coverage: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fileSystem.readDirectory(coverage);

  return yield* Effect.forEach(
    Array.filter(files, String.endsWith('.json')),
    (file) => {
      return fileSystem.readFileString(path.join(coverage, file));
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * A chunk of the bundle to hint: its path in the bundle, the functions that ran in it and where its declarations go.
 */
interface HintedChunk {
  readonly executed: readonly FunctionRange[];
  readonly file: string;
  readonly placement: DeclarationPlacement;
}

/**
 * Rewrites a chunk of the bundle with the compile hints for the functions that ran in it, and gives how many characters
 * the hints added.
 */
const hintChunk = Effect.fn('hintChunk')(function* (dist: string, { executed, file, placement }: HintedChunk) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const chunk = path.join(dist, file);
  const source = yield* fileSystem.readFileString(chunk);
  const hinted = withCompileHints(source, executed, placement);

  if (hinted !== source) {
    yield* fileSystem.writeFileString(chunk, hinted);
  }

  return hinted.length - source.length;
});

/**
 * The chunks of the bundle in the given folder that are part of a static import cycle, by their paths in the bundle.
 */
const cyclicChunks = Effect.fn('cyclicChunks')(function* (dist: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.readDirectory(dist, {
    recursive: true,
  });

  const imports = yield* Effect.forEach(
    Array.filter(files, String.endsWith('.mjs')),
    (file) => {
      return Effect.map(fileSystem.readFileString(path.join(dist, file)), (source): readonly [string, readonly string[]] => {
        return [file, staticImports(file, source)];
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  return chunksInImportCycles(Record.fromEntries(imports));
});

/**
 * Runs the bin on every profiled hook call, writing their coverage into the profile's folder, and gives the functions
 * that ran in the bundle at the given URL.
 */
const profiledFunctions = Effect.fn('profiledFunctions')(function* (profile: Profile, bundle: string) {
  yield* Effect.forEach(
    PROFILED_CALLS,
    (call) => {
      return profiledRun(profile, call);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const coverages = yield* coverageTexts(profile.coverage);

  return yield* executedFunctions(bundle, coverages);
});

/**
 * Rewrites every chunk of the bundle in which functions ran with its compile hints, keeping the declarations of a chunk
 * of an import cycle where they are, and gives how many characters each chunk grew by.
 */
const hintBundle = Effect.fn('hintBundle')(function* (dist: string, executed: { readonly [File in string]: readonly FunctionRange[] }) {
  const cyclic = yield* cyclicChunks(dist);

  return yield* Effect.forEach(
    Record.toEntries(executed),
    ([file, functions]) => {
      return hintChunk(dist, {
        executed: functions,
        file,
        placement: HashSet.has(cyclic, file) ? 'keep' : 'hoist',
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * Runs the freshly built bundle on a few hook calls with Node recording which functions ran, then wraps those functions
 * in parentheses in the chunks, hoisting the declarations of their top level (`withCompileHints`), so that V8 compiles
 * them with their chunk and Node's compile cache keeps them: a warm hook then compiles none of them, a large share of
 * its CPU time (docs/bin.md, "A warm hook answers within 200 ms of CPU time"). `npm run build` runs it after `vp pack`.
 */
const applyCompileHints = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, '..', '..');
  const dist = yield* fileSystem.realPath(path.join(packageRoot, 'dist'));
  const distUrl = yield* path.toFileUrl(dist);

  const scratch = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'harness-kit-compile-hints-',
  });

  const profile: Profile = {
    coverage: path.join(scratch, 'coverage'),
    packageRoot,
    project: yield* profiledProject(packageRoot, path.join(scratch, 'project')),
  };

  const executed = yield* profiledFunctions(profile, `${distUrl.href}/`);
  const added = yield* hintBundle(dist, executed);

  yield* Console.log(`compile hints: ${Number.sumAll(added)} characters added to ${Array.length(Array.filter(added, Number.isGreaterThan(0)))} chunks`);
});

applyCompileHints.pipe(Effect.scoped, Effect.provide(NodeServices.layer), NodeRuntime.runMain());
