import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Layer, Path, Predicate, Ref } from 'effect';
import { HttpServer } from 'effect/http';
import { ChildProcess } from 'effect/process';

import { refusingGitHubApi } from '#tests/helpers/refusing-github-api.ts';
import { spawnedBinEnv } from '#tests/helpers/spawned-bin-env.ts';

/**
 * How long a run of the bin may take: starting Node on the sources and planning takes a second or two, far below it.
 */
export const RUN_DEADLINE = Duration.seconds(15);

/**
 * How long a case may run: the deadline, with room to spare.
 */
export const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The manifest of a repository of one npm workspace named `@acme/widgets` whose manifest names `acme/widgets`.
 */
export const WIDGETS_MANIFEST = {
  name: '@acme/widgets',
  repository: {
    type: 'git',
    url: 'git+https://github.com/acme/widgets.git',
  },
  type: 'module',
  version: '1.0.0',
};

/**
 * What a case adds to a run of the bin: environment variables, files of the repository beside its manifest and
 * configuration, and a module of the repository Node imports before the bin (`--import`).
 */
export interface BinSetting {
  readonly env?: { readonly [Name in string]: string };
  readonly files?: FileTree;
  readonly preload?: string;
}

/**
 * Starts a local stand-in for GitHub's REST API that refuses every read ({@link refusingGitHubApi}) for the scope, and
 * returns its address.
 */
const standInGitHub = Effect.gen(function* () {
  const authorizations = yield* Ref.make<readonly string[]>([]);
  const api = yield* Layer.build(refusingGitHubApi(authorizations));

  return yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(api));
});

/**
 * Runs the bin from the package's sources, `release-kit plan --config release.config.ts`, in a repository whose
 * `release.config.ts` is the given text, as a job of `acme/widgets` would (outside GitHub Actions unless the case says
 * so, with what the case adds); returns its exit code and what it wrote, or fails when it has not ended by
 * {@link RUN_DEADLINE}. Its GitHub is a local stand-in that refuses every read ({@link refusingGitHubApi}), so no run
 * reaches the real API or depends on the machine's token.
 */
export const planIn = Effect.fn('planIn')(function* (configText: string, inActions: boolean, { env = {}, files = {}, preload }: BinSetting = {}) {
  const path = yield* Path.Path;
  const origin = yield* standInGitHub;

  const root = yield* temporaryDirectory({
    ...files,
    'package.json': WIDGETS_MANIFEST,
    'release.config.ts': configText,
  });

  const bin = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'bin.ts');
  const preloads = Predicate.isUndefined(preload) ? [] : ['--import', path.join(root, preload)];

  return yield* runBoundedProcess(
    ChildProcess.make('node', [...preloads, '--no-warnings', bin, 'plan', '--config', 'release.config.ts'], {
      cwd: root,
      env: {
        GITHUB_ACTIONS: inActions ? 'true' : undefined,
        GITHUB_API_URL: origin,
        GITHUB_OUTPUT: undefined,
        GITHUB_REPOSITORY: 'acme/widgets',
        GITHUB_STEP_SUMMARY: undefined,
        GITHUB_TOKEN: 'stand-in-token',
        ...spawnedBinEnv(),
        ...env,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    RUN_DEADLINE,
  );
});
