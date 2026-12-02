import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceFolderList } from '@microeinhundert/oxlint-config/workspace-folders';
import { packageRoot, workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, Schema, String } from 'effect';

/**
 * The workspace packages that run in neither runtime the Runtime bullet of `AGENTS.md` classifies: the Site itself,
 * the documentation site, the plugin deliverable and the configuration-only TypeScript preset.
 */
const UNCLASSIFIED_PACKAGES: readonly string[] = ['@microeinhundert/docs', '@microeinhundert/studio-plugin', '@microeinhundert/studio-site', '@microeinhundert/typescript-config'];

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
 * Decodes a package manifest into its name.
 */
const decodePackageName = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
);

/**
 * The names of every workspace package, read from the `package.json` of each folder the root manifest's `workspaces`
 * globs name.
 */
const workspacePackages = Effect.fn('workspacePackages')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folders = yield* workspaceFolderList(root);

  return yield* Effect.forEach(
    folders,
    (folder) => {
      return Effect.gen(function* () {
        const manifest = yield* fileSystem.readFileString(path.join(root, folder, 'package.json'));
        const { name } = yield* decodePackageName(manifest);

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
      const root = yield* workspaceRoot(import.meta.dirname);
      const site = yield* packageRoot(import.meta.dirname);
      const guide = yield* fileSystem.readFileString(path.join(site, 'AGENTS.md'));
      const worker = namesAfter(guide, 'workspace packages the Worker bundles');
      const node = namesAfter(guide, 'the build and test packages');
      const packages = yield* workspacePackages(root);

      assert.isAbove(worker.length, 0, 'the Runtime bullet no longer lists the packages the Worker bundles');
      assert.isAbove(node.length, 0, 'the Runtime bullet no longer lists the Node.js packages');
      assert.sameMembers(
        Array.sort([...worker, ...node, ...UNCLASSIFIED_PACKAGES], Order.String),
        Array.sort(packages, Order.String),
        "The Site's AGENTS.md, Runtime bullet: list every workspace package once, under the Worker bundles or the Node.js packages (or add it to UNCLASSIFIED_PACKAGES when it is neither), and drop the packages that no longer exist",
      );
    });
  });
});
