import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceFolderList } from '@microeinhundert/oxlint-config/workspace-folders';
import { packageRoot, workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, Record, Result, Schema, String } from 'effect';

/**
 * The packages the Runtime bullet of `AGENTS.md` leaves out, since they run in neither runtime: the Site itself, the
 * plugin deliverable and the configuration-only TypeScript preset.
 */
const UNCLASSIFIED_PACKAGES: readonly string[] = ['@microeinhundert/studio-plugin', '@microeinhundert/studio-site', '@microeinhundert/typescript-config'];

/**
 * A manifest's map of the packages it depends on, empty when the manifest leaves it out.
 */
const DependenciesSchema = Schema.Record(Schema.String, Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));

/**
 * A workspace's manifest, reduced to its name and the packages it depends on.
 */
const ManifestSchema = Schema.Struct({
  dependencies: DependenciesSchema,
  devDependencies: DependenciesSchema,
  name: Schema.String,
  peerDependencies: DependenciesSchema,
});

/**
 * Decodes the text of a workspace's `package.json`.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(ManifestSchema));

/**
 * A workspace: its folder below the root, its name and every package its manifest depends on.
 */
interface Workspace {
  readonly dependencies: readonly string[];
  readonly folder: string;
  readonly name: string;
}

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
 * Every workspace of the repository, from the folders the root manifest's `workspaces` globs name.
 */
const workspaces = Effect.fn('workspaces')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folders = yield* workspaceFolderList(root);

  return yield* Effect.forEach(
    folders,
    (folder) => {
      return Effect.gen(function* () {
        const text = yield* fileSystem.readFileString(path.join(root, folder, 'package.json'));
        const manifest = yield* decodeManifest(text);

        const workspace: Workspace = {
          dependencies: [...Record.keys(manifest.dependencies), ...Record.keys(manifest.devDependencies), ...Record.keys(manifest.peerDependencies)],
          folder,
          name: manifest.name,
        };

        return workspace;
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The names of the workspaces the named ones depend on, directly or through another workspace, the named ones included.
 */
const dependencyClosure = (all: readonly Workspace[], names: readonly string[]): readonly string[] => {
  const known = Array.map(all, (workspace) => {
    return workspace.name;
  });

  const next = Array.dedupe([
    ...names,
    ...Array.flatMap(all, (workspace) => {
      if (!Array.contains(names, workspace.name)) {
        return [];
      }

      return Array.intersection(workspace.dependencies, known);
    }),
  ]);

  if (next.length === names.length) {
    return names;
  }

  return dependencyClosure(all, next);
};

/**
 * The workspaces the Runtime bullet classifies: those of the Site's project folder (`projects/<project>/`) and every
 * workspace the Site depends on, directly or through another workspace.
 */
const classifiedPackages = Effect.fn('classifiedPackages')(function* (root: string, site: string) {
  const path = yield* Path.Path;
  const all = yield* workspaces(root);
  const project = pipe(path.relative(root, site), String.split('/'), Array.take(2), Array.join('/'));

  const own = Array.filterMap(all, (workspace) => {
    if (!pipe(workspace.folder, String.startsWith(`${project}/`))) {
      return Result.failVoid;
    }

    return Result.succeed(workspace.name);
  });

  const siteName = Array.findFirst(all, (workspace) => {
    return path.join(root, workspace.folder) === site;
  });

  const used = Option.match(siteName, {
    onNone: Array.empty<string>,
    onSome: (workspace) => {
      return dependencyClosure(all, [workspace.name]);
    },
  });

  return Array.dedupe([...own, ...used]);
});

layer(NodeServices.layer)('The Runtime bullet of AGENTS.md', (it) => {
  it.effect("classifies every workspace of the Site's project and every workspace it uses as Worker-bundled or Node tooling, and names no other", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* workspaceRoot(import.meta.dirname);
      const site = yield* packageRoot(import.meta.dirname);
      const guide = yield* fileSystem.readFileString(path.join(site, 'AGENTS.md'));
      const worker = namesAfter(guide, 'workspace packages the Worker bundles');
      const node = namesAfter(guide, 'the build and test packages');
      const packages = yield* classifiedPackages(root, site);

      assert.isAbove(worker.length, 0, 'the Runtime bullet no longer lists the packages the Worker bundles');
      assert.isAbove(node.length, 0, 'the Runtime bullet no longer lists the Node.js packages');
      assert.sameMembers(
        Array.sort([...worker, ...node, ...UNCLASSIFIED_PACKAGES], Order.String),
        Array.sort(packages, Order.String),
        "The Site's AGENTS.md, Runtime bullet: list every workspace of the Site's project and every workspace the Site uses once, under the Worker bundles or the Node.js packages (or add it to UNCLASSIFIED_PACKAGES when it is neither), and drop the others",
      );
    });
  });
});
