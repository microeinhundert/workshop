import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, HANGING, printing, type ProcessAnswer, scriptedSpawner, signalled, type StartedProcess, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, Exit, FileSystem, Function, Option, Path, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { Site, type SiteBuild, type SiteBuilder } from '#src/shared/api/site.ts';
import type { SiteCommandFailed } from '#src/shared/model/site-failures.ts';
import { withRetriesElapsed } from '#tests/helpers/elapsed-retries.ts';

/**
 * Runs an operation of the live Site service.
 */
const withSite = Effect.fnUntraced(function* <Value>(operation: (site: (typeof Site)['Service']) => Effect.Effect<Value, SiteCommandFailed>) {
  const site = yield* Site;

  return yield* operation(site);
});

/**
 * A site's build by the turbo task `build`.
 */
const BY_TASK: SiteBuilder = {
  kind: 'task',
  name: 'build',
};

/**
 * A site's build by the script `pages` of its manifest.
 */
const BY_SCRIPT: SiteBuilder = {
  kind: 'script',
  name: 'pages',
};

/**
 * Builds a site in a repository whose build answers as given, its output folder written
 * beforehand where `writes` says; the exit, the processes started and the repository's root.
 */
const buildOverScript = Effect.fnUntraced(function* (answer: ProcessAnswer, writes: boolean, builder: SiteBuilder = BY_TASK) {
  const path = yield* Path.Path;

  const files = writes
    ? {
        'packages/site/dist/index.html': 'built',
      }
    : {};

  const root = yield* temporaryDirectory(files);
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const build: SiteBuild = {
    basePath: '/widgets',
    builder,
    folder: path.join(root, 'packages/site'),
    output: path.join(root, 'packages/site/dist'),
    root,
    workspace: '@acme/site',
  };

  const exit = yield* withSite((site) => {
    return site.build(build);
  }).pipe(Effect.provideServiceEffect(Site, Site.make), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, Function.constant(answer))), Effect.exit);

  return {
    exit,
    processes: yield* Ref.get(started),
    root,
  };
});

/**
 * The message of the failure an exit ended with, none for a success.
 */
const failureMessage = (exit: Exit.Exit<unknown, SiteCommandFailed>) => {
  return Option.map(Exit.findErrorOption(exit), (failure) => {
    return failure.message;
  });
};

layer(NodeServices.layer)('Site over the command line', (it) => {
  it.effect("runs the workspace's turbo task in the repository's root, and succeeds once the output folder is there", () => {
    return Effect.gen(function* () {
      const run = yield* buildOverScript(printing(''), true);

      assert.isTrue(Exit.isSuccess(run.exit));
      assert.deepStrictEqual(
        Array.map(run.processes, (process) => {
          return [process.line, process.cwd];
        }),
        [['npx --no-install turbo run build --filter=@acme/site', Option.some(run.root)]],
      );
    });
  });

  it.effect("runs the manifest's script in the workspace's folder, and succeeds once the output folder is there", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const run = yield* buildOverScript(printing(''), true, BY_SCRIPT);

      assert.isTrue(Exit.isSuccess(run.exit));
      assert.deepStrictEqual(
        Array.map(run.processes, (process) => {
          return [process.line, process.cwd];
        }),
        [['npm run --silent -- pages', Option.some(path.join(run.root, 'packages/site'))]],
      );
    });
  });

  it.effect.each([
    {
      builder: BY_SCRIPT,
      title: 'a script',
    },
    {
      builder: BY_TASK,
      title: 'a turbo task',
    },
  ])('builds by $title with the base path set and without the workflow token under either name, which a build has no use for', ({ builder }) => {
    return Effect.gen(function* () {
      const run = yield* buildOverScript(printing(''), true, builder);

      assert.deepStrictEqual(
        Array.map(run.processes, (process) => {
          return process.env;
        }),
        [
          {
            extends: true,
            variables: {
              GH_TOKEN: undefined,
              GITHUB_TOKEN: undefined,
              PAGES_BASE_PATH: '/widgets',
            },
          },
        ],
      );
    });
  });

  it.effect('fails with the exit code where the build fails', () => {
    return Effect.gen(function* () {
      const run = yield* buildOverScript(failing('the docs do not compile\n'), true);

      assert.deepStrictEqual(failureMessage(run.exit), Option.some('`npx --no-install turbo run build --filter=@acme/site` exited with 1. Anything it printed is above.'));
    });
  });

  it.effect.each([
    {
      build: 'The `pages` script of @acme/site wrote no ',
      builder: BY_SCRIPT,
      title: 'a script',
    },
    {
      build: 'The `build` task of @acme/site wrote no ',
      builder: BY_TASK,
      title: 'a turbo task',
    },
  ])('fails where $title wrote no output folder', ({ build, builder }) => {
    return Effect.gen(function* () {
      const run = yield* buildOverScript(printing(''), false, builder);

      assert.include(Option.getOrElse(failureMessage(run.exit), Function.constant('')), build);
    });
  });

  it.effect('fails with a rerun fix where a signal ended the build', () => {
    return Effect.gen(function* () {
      const run = yield* buildOverScript(signalled('SIGKILL'), true);

      assert.deepStrictEqual(failureMessage(run.exit), Option.some('`npx --no-install turbo run build --filter=@acme/site` was stopped by SIGKILL before it finished. Anything it printed is above.'));
    });
  });

  it.effect('stops a build that outlasts its share of the build job, naming the input that gives it longer', () => {
    return Effect.gen(function* () {
      const { exit } = yield* buildOverScript(HANGING, true).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({
            env: {
              RELEASE_KIT_BUILD_ENDS: '60',
            },
          }),
        ),
        withRetriesElapsed,
      );

      const failure = Exit.findErrorOption(exit);

      assert.deepStrictEqual(
        Option.map(failure, (error) => {
          return [error.message, error.fix];
        }),
        Option.some([
          '`npx --no-install turbo run build --filter=@acme/site` had not finished after 1m and was stopped. Anything it printed is above.',
          'Where the build needs longer, give the release workflow a higher `build-timeout`, then rerun it; where the command hangs, run it by hand to see what it waits for.',
        ]),
      );
    });
  });

  it.effect('packs a folder into a tarball with tar and unpacks it again into a new folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/assets/app.js': 'console.log(1);\n',
        'dist/index.html': '<h1>Widgets</h1>\n',
      });

      const file = path.join(root, 'site.tar.gz');
      const unpacked = path.join(root, 'out/site');

      yield* withSite((site) => {
        return Effect.andThen(site.archive(path.join(root, 'dist'), file), site.extract(file, unpacked));
      }).pipe(Effect.provideServiceEffect(Site, Site.make));

      const page = yield* fileSystem.readFileString(path.join(unpacked, 'index.html'));
      const script = yield* fileSystem.readFileString(path.join(unpacked, 'assets/app.js'));

      assert.strictEqual(page, '<h1>Widgets</h1>\n');
      assert.strictEqual(script, 'console.log(1);\n');
    });
  });

  it.effect('lists the tarball before it unpacks it, keeping no owner the tarball names', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory({});
      const started = yield* Ref.make<readonly StartedProcess[]>([]);
      const file = path.join(root, 'site.tar.gz');
      const folder = path.join(root, 'site');

      yield* withSite((site) => {
        return site.extract(file, folder);
      }).pipe(Effect.provideServiceEffect(Site, Site.make), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, Function.constant(printing('')))));

      const processes = yield* Ref.get(started);

      assert.deepStrictEqual(
        Array.map(processes, (process) => {
          return process.line;
        }),
        [`tar --list --verbose --gzip --file ${file}`, `tar --extract --no-same-owner --gzip --file ${file} --directory ${folder}`],
      );
    });
  });

  it.effect.each([
    {
      link: (fileSystem: FileSystem.FileSystem, target: string, link: string) => {
        return fileSystem.symlink(target, link);
      },
      title: 'a symbolic link',
    },
    {
      link: (fileSystem: FileSystem.FileSystem, target: string, link: string) => {
        return fileSystem.link(target, link);
      },
      title: 'a hard link',
    },
  ])('refuses to unpack a tarball that holds $title, unpacking nothing', ({ link }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'dist/index.html': '<h1>Widgets</h1>\n',
      });

      yield* link(fileSystem, path.join(root, 'dist/index.html'), path.join(root, 'dist/linked.html'));
      const file = path.join(root, 'site.tar.gz');
      const unpacked = path.join(root, 'out/site');

      const exit = yield* withSite((site) => {
        return Effect.andThen(site.archive(path.join(root, 'dist'), file), site.extract(file, unpacked));
      }).pipe(Effect.provideServiceEffect(Site, Site.make), Effect.exit);

      assert.include(Option.getOrElse(failureMessage(exit), Function.constant('')), 'linked.html');
      const made = yield* fileSystem.exists(unpacked);
      assert.isFalse(made);
    });
  });

  it.effect('fails with a fix where the tarball to unpack is missing', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory({});

      const exit = yield* withSite((site) => {
        return site.extract(path.join(root, 'missing.tar.gz'), path.join(root, 'site'));
      }).pipe(Effect.provideServiceEffect(Site, Site.make), Effect.exit);

      const message = Option.getOrElse(failureMessage(exit), Function.constant(''));

      assert.include(message, 'missing.tar.gz');
      assert.match(message, /exited with [1-9]\d*/u);
    });
  });
});
