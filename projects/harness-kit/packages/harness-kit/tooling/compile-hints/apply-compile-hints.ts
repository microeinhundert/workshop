import { runProcess, unindent } from '@microeinhundert/effect-kit';
import { Array, Console, Duration, Effect, FileSystem, Number, Option, Path, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { type HookEvent, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { HOOK_NODE_OPTIONS } from '#src/features/settings/model/hook-settings.ts';
import { hookInputOf, hookPayloadOf, postToolUseEdit, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

import { hintBundle } from './bundle-hints.ts';
import { CompileHintsFailed } from './compile-hints-failures.ts';
import { executedFunctions } from './compile-hints.ts';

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
  import { DecisionSchema, defineConfig, type HookInput } from '@microeinhundert/harness-kit';
  import { Duration, Effect, Option } from '@microeinhundert/harness-kit/effect';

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
      ...preToolUse('npm run test -- --filter=@acme/site'),
      agentType: Option.some('verifier'),
    }),
  },
  {
    event: 'PostToolUse',
    input: postToolUseEdit('README.md'),
  },
];

/**
 * A project whose hooks run the package's bundle: the profiled configuration, and `@microeinhundert/harness-kit` linked
 * to the package folder, so the configuration loads the same bundle as the bin.
 */
const profiledProject = Effect.fn('profiledProject')(function* (packageRoot: string, project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.join(project, 'node_modules', '@microeinhundert'), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(project, 'harness.config.ts'), PROFILED_CONFIG);
  yield* fileSystem.symlink(packageRoot, path.join(project, 'node_modules', '@microeinhundert', 'harness-kit'));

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
 * A package folder in the scratch folder whose `dist` is the given build, so the profiled hooks and the configuration's
 * import of `@microeinhundert/harness-kit` load that build, which the build writes beside `dist/` until it is complete
 * (`staged-build.ts`): the package's `package.json`, whose exports the import resolves through, and `dist` linked to the
 * build.
 */
const packageOfBuild = Effect.fn('packageOfBuild')(function* (packageRoot: string, dist: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* fileSystem.copyFile(path.join(packageRoot, 'package.json'), path.join(folder, 'package.json'));
  yield* fileSystem.symlink(dist, path.join(folder, 'dist'));

  return folder;
});

/**
 * Runs the freshly built bundle in the given folder on a few hook calls with Node recording which functions ran, then
 * wraps those functions in parentheses in the chunks, hoisting the declarations of their top level
 * (`withCompileHints`), so that V8 compiles them with their chunk and Node's compile cache keeps them: a warm hook then
 * compiles none of them, a large share of its CPU time (docs/bin.md, "A warm hook answers within 200 ms of CPU time").
 * `npm run build` runs it after `vp pack` (`build.ts`).
 */
export const applyCompileHints = Effect.fn('applyCompileHints')(function* (packageRoot: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = yield* fileSystem.realPath(folder);
  const distUrl = yield* path.toFileUrl(dist);

  const scratch = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'harness-kit-compile-hints-',
  });

  const builtPackage = yield* packageOfBuild(packageRoot, dist, path.join(scratch, 'package'));

  const profile: Profile = {
    coverage: path.join(scratch, 'coverage'),
    packageRoot: builtPackage,
    project: yield* profiledProject(builtPackage, path.join(scratch, 'project')),
  };

  const executed = yield* profiledFunctions(profile, `${distUrl.href}/`);
  const added = yield* hintBundle(dist, executed);

  yield* Console.log(`compile hints: ${Number.sumAll(added)} characters added to ${Array.length(Array.filter(added, Number.isGreaterThan(0)))} chunks`);
}, Effect.scoped);
