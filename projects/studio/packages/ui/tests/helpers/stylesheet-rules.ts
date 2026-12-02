import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';

/**
 * A rule of a stylesheet, as its selector and its declarations: the innermost rules only, so a rule inside an
 * `@media` block is read without the block.
 */
const RULE_PATTERN = /([^{}]+)\{([^{}]*)\}/gu;

/**
 * A comment of a stylesheet.
 */
const COMMENT_PATTERN = /\/\*[\s\S]*?\*\//gu;

/**
 * A rule of one of the Studio's CSS modules: its stylesheet, its selector and its declarations, as written.
 */
export interface StylesheetRule {
  readonly declarations: string;
  readonly path: string;
  readonly selector: string;
}

/**
 * A declaration of a rule, as its property and its value.
 */
export interface Declaration {
  readonly property: string;
  readonly value: string;
}

/**
 * The source folders whose stylesheets hold every surface's styles: the UI kit's and the Site's.
 */
const sourceFolders = Effect.gen(function* () {
  const path = yield* Path.Path;

  return [path.join(import.meta.dirname, '../../src'), path.join(import.meta.dirname, '../../../../apps/site/src')];
});

/**
 * The paths of the CSS module files below a folder.
 */
const cssFilesBelow = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.glob('**/*.module.css', {
    root: folder,
  });

  return pipe(
    entries,
    Array.map((entry) => {
      return path.join(folder, entry);
    }),
  );
});

/**
 * The text of a CSS module file, with its comments left out, with its path from the repository root (`projects/studio/apps/site/src/…`
 * or `projects/studio/packages/ui/src/…`), so a report names the package a stylesheet is in.
 */
const readStylesheet = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const css = yield* fileSystem.readFileString(file);
  const root = yield* workspaceRoot(import.meta.dirname);

  return {
    css: pipe(css, String.replaceAll(COMMENT_PATTERN, '')),
    path: path.relative(root, file),
  };
});

/**
 * The text of every CSS module file below the source folders, with its comments left out, each with its path.
 */
const stylesheets = Effect.gen(function* () {
  const folders = yield* sourceFolders;

  const files = yield* Effect.forEach(folders, cssFilesBelow, {
    concurrency: 'unbounded',
  });

  return yield* Effect.forEach(Array.flatten(files), readStylesheet, {
    concurrency: 'unbounded',
  });
});

/**
 * The text of a match's group, or nothing when it matched none.
 */
const groupOf = (match: RegExpMatchArray, group: number) => {
  return Option.getOrElse(Array.get(match, group), Function.constant(''));
};

/**
 * Every rule of every CSS module of the UI kit and the Site, in the order each stylesheet writes them.
 */
export const stylesheetRules = Effect.map(
  stylesheets,
  Array.flatMap((sheet) => {
    return pipe(
      sheet.css,
      String.matchAll(RULE_PATTERN),
      Array.fromIterable,
      Array.map((match): StylesheetRule => {
        return {
          declarations: groupOf(match, 2),
          path: sheet.path,
          selector: pipe(groupOf(match, 1), String.trim),
        };
      }),
    );
  }),
);

/**
 * The declarations of a rule, each as its property and its value.
 */
export const declarationsOf = (rule: StylesheetRule): readonly Declaration[] => {
  return pipe(
    rule.declarations,
    String.split(';'),
    Array.flatMap((declaration) => {
      return pipe(
        declaration,
        String.indexOf(':'),
        Option.map((colon) => {
          return {
            property: pipe(declaration, String.slice(0, colon), String.trim),
            value: pipe(declaration, String.slice(colon + 1), String.trim),
          };
        }),
        Option.toArray,
      );
    }),
  );
};
