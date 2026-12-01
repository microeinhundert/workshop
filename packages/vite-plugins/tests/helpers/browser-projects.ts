import { Effect, FileSystem, Path, Record } from 'effect';

import { bundleBrowserEntries } from '#src/app/vite/browser-bundle.ts';

/**
 * The entries of {@link BROWSER_PROJECT}.
 */
export const BROWSER_ENTRIES = {
  document: './document.ts',
  hydrate: './hydrate.ts',
};

/**
 * A browser project whose `document` entry imports a CSS module and whose `hydrate` entry loads a second module with a
 * dynamic import, so the build emits both entries, a shared chunk and one stylesheet.
 */
export const BROWSER_PROJECT = {
  'document.ts': "import styles from './page.module.css';\n\nexport const pageClass: string = styles.page;\n",
  'greeting.ts': "export const greeting = 'hello';\n",
  'hydrate.ts': "export const hydrate = async (): Promise<string> => {\n  const { greeting } = await import('./greeting.ts');\n\n  return greeting;\n};\n",
  'page.module.css': '.page {\n  color: red;\n}\n',
};

/**
 * Writes the files of a project, by path relative to its root (folders included), into a temporary directory removed
 * when the test's scope closes; succeeds with its root.
 */
export const projectOf = Effect.fn('projectOf')(function* (files: { readonly [key: string]: string }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fileSystem.makeTempDirectoryScoped();

  yield* Effect.forEach(
    Record.toEntries(files),
    ([file, text]) => {
      const target = path.join(root, file);

      return Effect.andThen(
        fileSystem.makeDirectory(path.dirname(target), {
          recursive: true,
        }),
        fileSystem.writeFileString(target, text),
      );
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return root;
});

/**
 * The files the browser build of {@link BROWSER_PROJECT} emits.
 */
export const builtBrowserProject = Effect.gen(function* () {
  const root = yield* projectOf(BROWSER_PROJECT);

  const { files } = yield* bundleBrowserEntries({
    define: {},
    entries: BROWSER_ENTRIES,
    keptOut: [],
    root,
  });

  return files;
});
