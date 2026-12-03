import { Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * The folder below the deployment's root that holds the typeface its pages are set in, with its license: the shell's
 * `src/app/fonts/`, which its own pages load too.
 */
export const FONTS_FOLDER = 'fonts';

/**
 * The typeface's file for Latin text, which every page uses first and so preloads.
 */
export const LATIN_FONT_FILE = 'schibsted-grotesk-latin.woff2';

/**
 * The stylesheet of the pages the assembler writes, beside this module.
 */
const STYLESHEET_FILE = 'root.css';

/**
 * What the stylesheet writes for the path the deployment is served under, in the URLs of its typeface's files.
 */
const BASE_PATH_PLACEHOLDER = '{{BASE_PATH}}';

/**
 * The stylesheet of the root pages, read from `root.css`, its typeface's files below the deployment's base path.
 */
export const rootStylesheet = Effect.fn('rootStylesheet')(function* (basePath: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stylesheet = yield* fileSystem.readFileString(path.join(import.meta.dirname, STYLESHEET_FILE));

  return pipe(stylesheet, String.replaceAll(BASE_PATH_PLACEHOLDER, basePath), String.trimEnd);
});
