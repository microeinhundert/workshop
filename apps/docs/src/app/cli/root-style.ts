import { SITE_FONTS, siteColorStyles } from '@microeinhundert/site-look';
import { TYPEFACE_DIRECTORY, TYPEFACE_STYLESHEET } from '@microeinhundert/site-look/typeface';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * The folder below the deployment's root that holds the typeface its pages are set in, with its license.
 */
export const FONTS_FOLDER = 'fonts';

/**
 * The stylesheet of the pages the assembler writes, beside this module.
 */
const STYLESHEET_FILE = 'root.css';

/**
 * The families of type as the custom properties the stylesheet names them by.
 */
const FAMILY_STYLES = `:root { --sans: ${SITE_FONTS.text}; --mono: ${SITE_FONTS.code}; }`;

/**
 * The stylesheet of the root pages: the look the site shares, its typeface's files below the deployment's base path,
 * and what `root.css` draws with it.
 */
export const rootStylesheet = Effect.fn('rootStylesheet')(function* (basePath: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const typeface = yield* fileSystem.readFileString(path.join(TYPEFACE_DIRECTORY, TYPEFACE_STYLESHEET));
  const stylesheet = yield* fileSystem.readFileString(path.join(import.meta.dirname, STYLESHEET_FILE));

  return pipe([pipe(typeface, String.replaceAll("url('./", `url('${basePath}${FONTS_FOLDER}/`)), siteColorStyles, FAMILY_STYLES, stylesheet], Array.join('\n'), String.trimEnd);
});
