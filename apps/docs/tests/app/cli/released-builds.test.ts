import { NodeHttpServer, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { inRealTime, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Context, Duration, Effect, FileSystem, Function, Layer, Match, Option, Path, type PlatformError, Ref, type Schema } from 'effect';
import { HttpRouter, type HttpServerRequest, HttpServerResponse } from 'effect/http';

import { releasedBuilds } from '#src/app/cli/released-builds.ts';
import type { BuildAtCommit } from '#src/shared/api/release-checkout.ts';
import { decodeProjectMetadata, encodeProjectMetadata } from '#src/shared/model/project-metadata.ts';
import { builtApp, FIXTURE_BASE, fixtureWorkspace } from '#tests/helpers/fixture-workspace.ts';

/**
 * The commit the stand-in says `@acme/alpha` was published from, which the fixture repository does not have.
 */
const OLDER_COMMIT = '616ca38e87b5532220bbb63192f8fe4f1a25843f';

/**
 * The commit the stand-in says `@acme/beta` was published from: the test sets it to the fixture repository's head.
 */
class HeadPublished extends Context.Service<HeadPublished, Ref.Ref<string>>()('@microeinhundert/docs/tests/app/cli/released-builds.test/HeadPublished') {
  static readonly layer = Layer.effect(this, Ref.make(''));
}

/**
 * The manifest the stand-in answers for a released version.
 */
const manifestOf = (version: string, gitHead: string) => {
  return HttpServerResponse.json({
    gitHead,
    version,
  });
};

/**
 * The stand-in's answer to a request for the version a package's `latest` names, by the path the request names.
 */
const answer = Effect.fn('answer')(function* (request: HttpServerRequest.HttpServerRequest) {
  const headPublished = yield* HeadPublished;
  const head = yield* Ref.get(headPublished);

  return yield* Match.value(request.url).pipe(
    Match.when('/@acme%2falpha/latest', () => {
      return manifestOf('1.4.0', OLDER_COMMIT);
    }),
    Match.when('/@acme%2fbeta/latest', () => {
      return manifestOf('2.0.0', head);
    }),
    Match.when('/@acme%2fbroken/latest', () => {
      return Effect.succeed(
        HttpServerResponse.empty({
          status: 503,
        }),
      );
    }),
    Match.when('/@acme%2fheadless/latest', () => {
      return HttpServerResponse.json({
        version: '0.1.0',
      });
    }),
    Match.orElse(() => {
      return Effect.succeed(
        HttpServerResponse.empty({
          status: 404,
        }),
      );
    }),
  );
});

/**
 * A stand-in for the npm registry on a free loopback port, with an
 * HTTP client that sends a path to it, and the platform's services.
 */
const standInRegistry = HttpRouter.serve(HttpRouter.add('GET', '/*', answer), {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(HeadPublished.layer), Layer.provideMerge(NodeServices.layer));

/**
 * A build of a commit that writes, for each folder, the pages and metadata an older
 * shell's build leaves (no release), with the commit in the page, and records each call.
 */
const standInBuild = (calls: Ref.Ref<readonly string[]>): BuildAtCommit<PlatformError.PlatformError | Schema.SchemaError, FileSystem.FileSystem | Path.Path> => {
  return Effect.fn('standInBuild')(function* ({ commit, folders }) {
    const checkout = yield* temporaryDirectory();

    yield* Ref.update(calls, Array.append(`${commit} ${Array.join(folders, ' ')}`));
    yield* Effect.forEach(
      folders,
      (folder) => {
        return Effect.flatMap(
          encodeProjectMetadata({
            description: 'Released',
            project: 'ignored',
            title: 'Released',
          }),
          (metadata) => {
            return writeFiles(checkout, {
              [`${folder}/dist/pages/index.html`]: `<html>${commit}</html>`,
              [`${folder}/dist/project.json`]: metadata,
            });
          },
        );
      },
      {
        concurrency: 1,
        discard: true,
      },
    );

    return checkout;
  });
};

/**
 * A build of a commit that writes nothing, as one whose docs app has another folder at that commit.
 */
const emptyBuild: BuildAtCommit<PlatformError.PlatformError | Schema.SchemaError, FileSystem.FileSystem | Path.Path> = () => {
  return temporaryDirectory();
};

/**
 * How long the step may take against the stand-in registry and a fixture repository, in real time.
 */
const STEP_LIMIT = Duration.seconds(20);

/**
 * A fixture workspace committed to a git repository of its own, with the docs of a package released from an older
 * commit (`alpha`), of one released from the head (`beta`), of one never released (`gamma`) and of a project without a
 * package (`delta`); gives the root and sets the head as the commit the stand-in names for `beta`.
 */
const releasedWorkspace = Effect.fn('releasedWorkspace')(function* () {
  const { root } = yield* fixtureWorkspace([
    {
      ...builtApp('alpha', 'Alpha'),
      release: {
        package: '@acme/alpha',
        version: '1.5.0',
      },
    },
    {
      ...builtApp('beta', 'Beta'),
      release: {
        package: '@acme/beta',
        version: '2.0.0',
      },
    },
    {
      ...builtApp('gamma', 'Gamma'),
      release: {
        package: '@acme/gamma',
        version: '0.1.0',
      },
    },
    builtApp('delta', 'Delta'),
  ]);

  yield* git(root, ['init', '--quiet']);
  yield* git(root, ['add', '--all']);
  yield* git(root, ['commit', '--quiet', '--message', 'Fixture']);

  const head = yield* git(root, ['rev-parse', 'HEAD']);

  const headPublished = yield* HeadPublished;

  yield* Ref.set(headPublished, head);

  return root;
});

/**
 * What a sub-site's page and metadata say after the step.
 */
const subSite = Effect.fn('subSite')(function* (root: string, project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = path.join(root, 'projects', project, 'apps', 'docs', 'dist');
  const page = yield* fileSystem.readFileString(path.join(dist, 'pages', 'index.html')).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));
  const text = yield* fileSystem.readFileString(path.join(dist, 'project.json'));
  const metadata = yield* decodeProjectMetadata(text);

  return {
    page,
    release: Option.fromUndefinedOr(metadata.release),
  };
});

/**
 * The failure the step stops with for a workspace whose one project
 * documents the named package, recording any build in `calls`.
 */
const stoppedFor = Effect.fn('stoppedFor')(function* (name: string, calls: Ref.Ref<readonly string[]>) {
  const { root } = yield* fixtureWorkspace([
    {
      ...builtApp('alpha', 'Alpha'),
      release: {
        package: name,
        version: '0.1.0',
      },
    },
  ]);

  yield* git(root, ['init', '--quiet']);
  yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Fixture']);

  return yield* releasedBuilds({
    basePath: FIXTURE_BASE,
    build: standInBuild(calls),
    registry: '',
    root,
  }).pipe(Effect.flip, inRealTime('the released step against the stand-in registry', STEP_LIMIT));
});

layer(standInRegistry)('releasedBuilds', (it) => {
  it.effect('builds a package released from another commit there, keeps one released from the head, leaves out one never released and keeps a project without a package', () => {
    return Effect.gen(function* () {
      const root = yield* releasedWorkspace();
      const calls = yield* Ref.make<readonly string[]>([]);

      const report = yield* releasedBuilds({
        basePath: FIXTURE_BASE,
        build: standInBuild(calls),
        registry: '',
        root,
      }).pipe(inRealTime('the released step against the stand-in registry', STEP_LIMIT));

      const alpha = yield* subSite(root, 'alpha');
      const beta = yield* subSite(root, 'beta');
      const gamma = yield* subSite(root, 'gamma');
      const delta = yield* subSite(root, 'delta');

      const built = yield* Ref.get(calls);

      assert.deepStrictEqual(built, [`${OLDER_COMMIT} projects/alpha/apps/docs`]);
      assert.deepStrictEqual(alpha, {
        page: Option.some(`<html>${OLDER_COMMIT}</html>`),
        release: Option.some({
          package: '@acme/alpha',
          version: '1.4.0',
        }),
      });
      assert.deepStrictEqual(beta.page, Option.some('<html><head><title>Beta</title></head></html>'));
      assert.isTrue(Option.isNone(gamma.page));
      assert.deepStrictEqual(delta, {
        page: Option.some('<html><head><title>Delta</title></head></html>'),
        release: Option.none(),
      });
      assert.deepStrictEqual(report, [`alpha: @acme/alpha@1.4.0, built from ${OLDER_COMMIT}`, 'beta: @acme/beta@2.0.0, built from this checkout', 'gamma: left out, since npm holds no release of @acme/gamma']);
    });
  });

  it.effect('stops where the build of a release wrote no docs, and keeps the ones built here', () => {
    return Effect.gen(function* () {
      const root = yield* releasedWorkspace();

      const failure = yield* releasedBuilds({
        basePath: FIXTURE_BASE,
        build: emptyBuild,
        registry: '',
        root,
      }).pipe(Effect.flip, inRealTime('the released step against the stand-in registry', STEP_LIMIT));

      const alpha = yield* subSite(root, 'alpha');

      assert.strictEqual(failure._tag, 'ReleaseBuildFailed');
      assert.include(failure.message, 'wrote no pages or no project.json to projects/alpha/apps/docs/dist');
      assert.deepStrictEqual(alpha.page, Option.some('<html><head><title>Alpha</title></head></html>'));
    });
  });

  it.effect('stops where the registry cannot tell the released version, or records no commit it was published from', () => {
    return Effect.gen(function* () {
      const calls = yield* Ref.make<readonly string[]>([]);
      const unreachable = yield* stoppedFor('@acme/broken', calls);
      const headless = yield* stoppedFor('@acme/headless', calls);
      const built = yield* Ref.get(calls);

      assert.strictEqual(unreachable._tag, 'ReleasedVersionUnknown');
      assert.include(unreachable.message, '@acme/broken could not be read (the registry answered 503)');
      assert.strictEqual(headless._tag, 'ReleasedVersionUnknown');
      assert.include(headless.message, 'npm records no commit that @acme/headless@0.1.0 was published from');
      assert.deepStrictEqual(built, []);
    });
  });
});
