import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, Schema, String } from 'effect';
import { Url } from 'effect/http';

/**
 * The workspace packages that run in neither runtime the Runtime bullet of `AGENTS.md` classifies: the Site itself,
 * the documentation site, the plugin deliverable and the configuration-only TypeScript preset.
 */
const UNCLASSIFIED_PACKAGES: readonly string[] = ['@studio/docs', '@studio/plugin', '@studio/site', '@studio/typescript-config'];

/**
 * The scoped package names a Runtime bullet lists.
 */
const PACKAGE_NAME = /@[\w-]+\/[\w-]+/gu;

/**
 * The package names inside the parenthesis that follows a phrase of the Runtime bullet.
 */
const namesAfter = (guide: string, phrase: string): readonly string[] => {
  return pipe(
    guide,
    String.split(phrase),
    Array.get(1),
    Option.map((rest) => {
      return pipe(
        rest,
        String.split(')'),
        Array.headNonEmpty,
        String.matchAll(PACKAGE_NAME),
        Array.fromIterable,
        Array.map((match) => {
          return match[0];
        }),
      );
    }),
    Option.getOrElse(Array.empty<string>),
  );
};

/**
 * The names of every workspace package, read from the `package.json` of each `apps/*` and `packages/*` directory.
 */
const workspacePackages = Effect.fn('workspacePackages')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const decode = Schema.decodeUnknownEffect(
    Schema.fromJsonString(
      Schema.Struct({
        name: Schema.String,
      }),
    ),
  );

  const directories = yield* Effect.forEach(
    ['apps', 'packages'],
    (group) => {
      return Effect.map(
        fileSystem.readDirectory(path.resolve(root, group)),
        Array.map((entry) => {
          return path.resolve(root, group, entry);
        }),
      );
    },
    {
      concurrency: 1,
    },
  );

  return yield* Effect.forEach(
    Array.flatten(directories),
    (directory) => {
      return Effect.gen(function* () {
        const manifest = yield* fileSystem.readFileString(path.resolve(directory, 'package.json'));
        const { name } = yield* decode(manifest);

        return name;
      });
    },
    {
      concurrency: 1,
    },
  );
});

layer(NodeServices.layer)('The Runtime bullet of AGENTS.md', (it) => {
  it.effect('classifies every workspace package as Worker-bundled or Node tooling, and names no other', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const url = yield* Effect.fromResult(Url.fromString('../../../..', import.meta.url));
      const root = yield* path.fromFileUrl(url);
      const guide = yield* fileSystem.readFileString(path.resolve(root, 'apps/site/AGENTS.md'));
      const worker = namesAfter(guide, 'workspace packages the Worker bundles');
      const node = namesAfter(guide, 'the build and test packages');
      const packages = yield* workspacePackages(root);

      assert.isAbove(worker.length, 0, 'the Runtime bullet no longer lists the packages the Worker bundles');
      assert.isAbove(node.length, 0, 'the Runtime bullet no longer lists the Node.js packages');
      assert.sameMembers(
        Array.sort([...worker, ...node, ...UNCLASSIFIED_PACKAGES], Order.String),
        Array.sort(packages, Order.String),
        'apps/site/AGENTS.md, Runtime bullet: list every workspace package once, under the Worker bundles or the Node.js packages (or add it to UNCLASSIFIED_PACKAGES when it is neither), and drop the packages that no longer exist',
      );
    });
  });
});
