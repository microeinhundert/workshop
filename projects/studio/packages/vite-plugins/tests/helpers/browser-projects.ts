import { Effect, FileSystem, Path, Record } from 'effect';

import { bundleBrowserEntries, bundleWidgetEntry } from '#src/app/vite/browser-bundle.ts';

/**
 * The entries of {@link BROWSER_PROJECT}.
 */
export const BROWSER_ENTRIES = {
  document: './document.ts',
  hydrate: './hydrate.ts',
};

/**
 * The entry of {@link BROWSER_PROJECT}'s widget.
 */
export const WIDGET_ENTRY = {
  widget: './widget.ts',
};

/**
 * A browser project whose `document` entry imports a CSS module and whose `hydrate` entry loads a second module with a
 * dynamic import, so the build emits both entries, a shared chunk and one stylesheet; its `widget` entry imports a CSS
 * module of its own and loads `greeting.ts` with a dynamic import too.
 */
export const BROWSER_PROJECT = {
  'document.ts': "import styles from './page.module.css';\n\nexport const pageClass: string = styles.page;\n",
  'greeting.ts': "export const greeting = 'hello';\n",
  'hydrate.ts': "export const hydrate = async (): Promise<string> => {\n  const { greeting } = await import('./greeting.ts');\n\n  return greeting;\n};\n",
  'page.module.css': '.page {\n  color: red;\n}\n',
  'widget.module.css': '.card {\n  color: blue;\n}\n',
  'widget.ts': "import styles from './widget.module.css';\n\nexport const cardClass: string = styles.card;\n\nexport const widget = async (): Promise<string> => {\n  const { greeting } = await import('./greeting.ts');\n\n  return greeting;\n};\n",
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
 * A symbolic link to a project's root, in a temporary directory removed when the test's scope closes: a root reached
 * through a link, as a checkout below a linked folder is, and as every temporary directory on macOS is (`/var` links to
 * `/private/var`).
 */
export const linkTo = Effect.fn('linkTo')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = yield* fileSystem.makeTempDirectoryScoped();
  const link = path.join(parent, 'project');

  yield* fileSystem.symlink(root, link);

  return link;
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

/**
 * The files the widget build of {@link BROWSER_PROJECT} emits.
 */
export const builtWidgetProject = Effect.gen(function* () {
  const root = yield* projectOf(BROWSER_PROJECT);

  return yield* bundleWidgetEntry({
    define: {},
    entries: WIDGET_ENTRY,
    keptOut: [],
    root,
  });
});
