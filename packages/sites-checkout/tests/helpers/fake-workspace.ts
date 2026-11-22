import { Effect, FileSystem, Path, Predicate, Schema } from 'effect';

import { runTool } from '#src/tool-run.ts';

/**
 * A file of a fake directory: its path relative to the directory and its text or manifest.
 */
interface FakeFile {
  readonly file: string;
  readonly text: Manifest | string;
}

/**
 * A manifest's fields.
 */
type Manifest = Readonly<Record<string, Schema.Json>>;

/**
 * JSON as text, indented by two spaces as npm writes manifests.
 */
const JsonTextSchema = Schema.fromJsonString(Schema.Json, {
  space: 2,
});

/**
 * Encodes JSON as text.
 */
const encodeJson = Schema.encodeEffect(JsonTextSchema);

/**
 * A file's text: as given, or a manifest as npm writes it, with a final line break.
 */
const fileText = (text: Manifest | string) => {
  if (Predicate.isString(text)) {
    return Effect.succeed(text);
  }

  return Effect.map(encodeJson(text), (encoded) => {
    return `${encoded}\n`;
  });
};

/**
 * The files of a workspace with three packages: `@studio/alpha`, which depends on `@studio/beta` at runtime and on
 * `@studio/gamma` only for development, `@studio/beta`, and `@studio/gamma`.
 */
const WORKSPACE_FILES: readonly FakeFile[] = [
  {
    file: 'packages/alpha/package.json',
    text: {
      dependencies: {
        '@studio/beta': '*',
      },
      devDependencies: {
        '@studio/gamma': '*',
      },
      name: '@studio/alpha',
      scripts: {
        test: 'vp test',
      },
      type: 'module',
    },
  },
  {
    file: 'packages/alpha/index.js',
    text: 'export const alpha = 1;\n',
  },
  {
    file: 'packages/alpha/lib/nested.js',
    text: 'export const nested = 1;\n',
  },
  {
    file: 'packages/alpha/.gitignore',
    text: 'dist/\n',
  },
  {
    file: 'packages/alpha/dist/build.js',
    text: 'built\n',
  },
  {
    file: 'packages/beta/package.json',
    text: {
      name: '@studio/beta',
    },
  },
  {
    file: 'packages/gamma/package.json',
    text: {
      name: '@studio/gamma',
    },
  },
];

/**
 * Writes the given files below a root, creating their folders.
 */
export const writeFiles = Effect.fnUntraced(function* (root: string, files: readonly FakeFile[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    files,
    ({ file, text }) => {
      return Effect.gen(function* () {
        const written = yield* fileText(text);

        yield* fileSystem.makeDirectory(path.dirname(path.join(root, file)), {
          recursive: true,
        });

        yield* fileSystem.writeFileString(path.join(root, file), written);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * A temporary Git repository, removed with the scope, holding the fake workspace: `packages/alpha/index.js` and
 * `lib/nested.js` are staged, `packages/alpha/stale.js` is staged but deleted from the working tree, and
 * `packages/alpha/dist/` is ignored.
 */
export const fakeWorkspace = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const repository = yield* fileSystem.makeTempDirectoryScoped();

  yield* writeFiles(repository, [
    ...WORKSPACE_FILES,
    {
      file: 'packages/alpha/stale.js',
      text: 'stale\n',
    },
  ]);

  yield* runTool({
    args: ['init', '--quiet'],
    cwd: repository,
    tool: 'git',
  });

  yield* runTool({
    args: ['add', 'packages/alpha/index.js', 'packages/alpha/stale.js'],
    cwd: repository,
    tool: 'git',
  });

  yield* fileSystem.remove(path.join(repository, 'packages/alpha/stale.js'));

  return repository;
});

/**
 * A temporary directory, removed with the scope, holding the given files.
 */
const directoryWith = Effect.fnUntraced(function* (files: readonly FakeFile[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const directory = yield* fileSystem.makeTempDirectoryScoped();

  yield* writeFiles(directory, files);

  return directory;
});

/**
 * A temporary checkout of a Site, removed with the scope, with the given manifest and a hosting manifest.
 */
export const fakeCheckout = (manifest: Manifest) => {
  return directoryWith([
    {
      file: 'package.json',
      text: manifest,
    },
    {
      file: '.openai/hosting.json',
      text: '{}\n',
    },
  ]);
};

/**
 * A temporary directory, removed with the scope, with the given manifest but no hosting manifest.
 */
export const unhostedCheckout = (manifest: Manifest) => {
  return directoryWith([
    {
      file: 'package.json',
      text: manifest,
    },
  ]);
};

/**
 * Decodes JSON text.
 */
const decodeJson = Schema.decodeEffect(JsonTextSchema);

/**
 * The JSON a file below a root holds.
 */
export const readJson = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, file));

  return yield* decodeJson(text);
});
