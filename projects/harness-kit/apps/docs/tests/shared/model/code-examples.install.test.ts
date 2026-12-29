import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { hermeticGit } from '@microeinhundert/git/testing';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Layer, Option, Path, pipe, Predicate, Ref, String } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { ChildProcess } from 'effect/process';

import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';
import { PackedKit, startRegistry } from '#tests/helpers/stand-in-registry.ts';

/**
 * How long a case may run: installs, the file's first of which fetches Effect from
 * npm's registry into the file's empty npm cache, and four runs of the command line.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * How long one block of the page may run, less than its case so that the
 * failure names the block: the slowest is the install that fills the npm cache.
 */
const BLOCK_LIMIT = Duration.minutes(2);

/**
 * The page that leads from an empty folder to a refused call.
 */
const QUICK_START = `${GUIDES_FOLDER}/getting-started/quick-start.mdx`;

/**
 * The folder the page has the reader create.
 */
const PROJECT = 'acme';

/**
 * How the page's outputs name that folder.
 */
const SHOWN_PROJECT = '/work/acme';

/**
 * The exit code of the hook when it refuses a call, as the page says.
 */
const REFUSED = 2;

/**
 * A registry URL of the stand-in at the given origin that no install named before: a fresh
 * path below it. npm keeps what a registry answered in its cache, keyed by URL, and with
 * `prefer_offline` answers from it without asking; an install that named the origin alone,
 * with a cache an earlier install on the same port had filled, would never reach the stand-in.
 */
const registryFor = Effect.fn('registryFor')(function* (origin: string) {
  const secureRandom = yield* SecureRandom.SecureRandom;
  const run = yield* secureRandom.uuidV4();

  return `${origin}/${run}`;
});

/**
 * Environment variables by name; an undefined one is taken out of the test run's.
 */
type ShellEnvironment = { readonly [Name in string]: string | undefined };

/**
 * The environment a reader's shell runs the page in: the file's npm cache, preferred over the network, a git identity,
 * and nothing of the session or the repository the tests themselves run in. Only the `@microeinhundert` scope goes to
 * a fresh registry URL of the stand-in at the given origin, named in a file of npm's settings outside the project: the
 * page asks for none, and the kit's dependencies (Effect) still come from npm's registry.
 */
const readerEnvironment = Effect.fn('readerEnvironment')(function* (origin: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const { cache } = yield* PackedKit;
  const settings = yield* fileSystem.makeTempFileScoped();
  const registry = yield* registryFor(origin);

  yield* fileSystem.writeFileString(settings, `@microeinhundert:registry=${registry}\n`);

  const environment: ShellEnvironment = {
    CLAUDE_PLUGIN_ROOT: undefined,
    CLAUDE_PROJECT_DIR: undefined,
    FORCE_COLOR: undefined,
    HARNESS_KIT_DEBUG: undefined,
    MICROEINHUNDERT_SOURCE: undefined,
    NO_COLOR: '1',
    NODE_V8_COVERAGE: undefined,
    npm_config_audit: 'false',
    npm_config_cache: cache,
    npm_config_fund: 'false',
    npm_config_globalconfig: settings,
    npm_config_prefer_offline: 'true',
    npm_config_update_notifier: 'false',
  };

  return environment;
});

/**
 * Runs a block of shell commands in the given folder, ending at the first that fails, as a reader would: both streams
 * of the block are its standard output, in the order they were written.
 */
const runBlock = (folder: string, commands: string, env: ShellEnvironment) => {
  return runProcess(
    ChildProcess.make('sh', ['-ec', `exec 2>&1\n${commands}`], {
      cwd: folder,
      env,
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(hermeticGit, inRealTime(commands, BLOCK_LIMIT));
};

/**
 * What a page has its reader do or see, in order: a block of commands to run,
 * the configuration to write, or the output of the block before it.
 */
const PAGE_STEP = /^```(?:bash|npm)\n(?<commands>[\s\S]*?)\n```$|<include [^>]*title="(?<title>[^"]+)"[^>]*>\s*(?<file>\S+)\s*<\/include>/gmu;

/**
 * A step of the page.
 */
interface PageStep {
  /**
   * The commands to run; none for a file the page embeds.
   */
  readonly commands: Option.Option<string>;
  /**
   * The embedded file, relative to the page; empty for commands.
   */
  readonly file: string;
  /**
   * The title of the embedded file; empty for commands.
   */
  readonly title: string;
}

/**
 * The commands of a block but for those that start Claude Code, which needs an account.
 */
const withoutClaude = (commands: string) => {
  const kept = Array.filter(String.split(commands, '\n'), Predicate.not(String.startsWith('claude ')));

  return Array.join(kept, '\n');
};

/**
 * The steps of the quick start, in the order the page gives them.
 */
const quickStartSteps = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const page = yield* fileSystem.readFileString(QUICK_START);

  return pipe(
    page,
    String.matchAll(PAGE_STEP),
    Array.fromIterable,
    Array.map(({ groups }): PageStep => {
      return {
        commands: Option.map(Option.fromUndefinedOr(groups?.commands), withoutClaude),
        file: groups?.file ?? '',
        title: groups?.title ?? '',
      };
    }),
  );
});

/**
 * Runs a block of the page in the folder it has the reader in (the project, once the page has created it) and returns
 * what it printed: every block succeeds, but for the hook, which refuses the call.
 */
const followCommands = Effect.fn('followCommands')(function* (folder: string, commands: string, env: ShellEnvironment) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const project = path.join(folder, PROJECT);
  const isCreated = yield* fileSystem.exists(project);
  const run = yield* runBlock(isCreated ? project : folder, commands, env);
  const isHook = pipe(commands, String.includes('harness-kit hook'));

  assert.strictEqual(run.exitCode, isHook ? REFUSED : 0, `${commands}\n${run.stdout}`);

  return pipe(run.stdout, String.replaceAll(project, SHOWN_PROJECT), String.trimEnd);
});

/**
 * Follows the steps of the page from an empty folder: runs each block, writes the configuration where the page shows
 * it, and holds each output the page shows to what the block before it printed. Returns the files of those outputs.
 */
const followPage = Effect.fn('followPage')(function* (folder: string, env: ShellEnvironment) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const steps = yield* quickStartSteps;
  const printed = yield* Ref.make('');
  const compared = yield* Ref.make<readonly string[]>([]);

  yield* Effect.forEach(
    steps,
    Effect.fnUntraced(function* ({ commands, file, title }: PageStep) {
      if (Option.isSome(commands)) {
        const output = yield* followCommands(folder, commands.value, env);

        return yield* Ref.set(printed, output);
      }

      const text = yield* fileSystem.readFileString(path.join(path.dirname(QUICK_START), file));

      if (pipe(title, String.startsWith('harness.config'))) {
        return yield* fileSystem.writeFileString(path.join(folder, PROJECT, title), text);
      }

      const output = yield* Ref.get(printed);

      assert.strictEqual(output, String.trimEnd(text), file);

      return yield* Ref.update(compared, Array.append(path.basename(file)));
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );

  return yield* Ref.get(compared);
});

// The kit is packed once for the block, so its build gets the block's timeout:
// Vitest's 10 s hook default is too short for `npm pack` on a loaded machine.
layer(PackedKit.layerNoDeps.pipe(Layer.provideMerge(Layer.merge(NodeServices.layer, SecureRandom.layerWebCrypto))), {
  excludeTestServices: true,
  timeout: Duration.minutes(1),
})('The quick start', (it) => {
  it.effect(
    'leads word for word from an empty folder to a refused call, every output as the page shows it',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        // The kit names real paths, and the temporary folder of macOS is behind a symbolic link.
        const folder = yield* Effect.flatMap(fileSystem.makeTempDirectoryScoped(), fileSystem.realPath);
        const { origin, requests } = yield* startRegistry;
        const env = yield* readerEnvironment(origin);
        const compared = yield* followPage(folder, env);
        const sent = yield* Ref.get(requests);

        assert.include(compared, 'refusal.txt');
        assert.isNotEmpty(sent);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'sends every install to the stand-in registry, even one on the port of an install before it',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        // Both installs share the file's npm cache, so that the second could be answered from what the first cached.
        const { manifest } = yield* PackedKit;
        const { origin, requests } = yield* startRegistry;

        const sentByInstall = yield* Effect.forEach(
          [1, 2],
          () => {
            return Effect.gen(function* () {
              const project = yield* fileSystem.makeTempDirectoryScoped();
              const env = yield* readerEnvironment(origin);
              const run = yield* runBlock(project, `npm init --yes\nnpm install --save-dev ${manifest.name}@${manifest.version}`, env);

              assert.strictEqual(run.exitCode, 0, run.stdout);

              return yield* Ref.getAndSet(requests, []);
            });
          },
          {
            concurrency: 1,
          },
        );

        // Each install asked for the listing and the tarball, so none was answered from the cache alone.
        assert.deepStrictEqual(Array.map(sentByInstall, Array.length), [2, 2]);
        assert.isTrue(Array.every(Array.flatten(sentByInstall), String.includes('harness-kit')));
      });
    },
    CASE_TIMEOUT,
  );
});
