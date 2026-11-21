import { Array, Effect, Function, HashSet, Option, Record, String } from 'effect';
import { Digest } from 'effect/crypto';

import type { BrowserEntry, BundleFile } from '#src/browser-bundle.ts';

/**
 * Length of the hex digest prefix used as the asset version.
 */
const VERSION_LENGTH = 16;

/**
 * Contents of one output file: a chunk's code or an asset's source text.
 */
const contentsOf = (file: BundleFile) => {
  if (file.type === 'chunk') {
    return file.code;
  }

  if (String.isString(file.source)) {
    return file.source;
  }

  return new TextDecoder().decode(file.source);
};

/**
 * Content hash of the build's files, used as the asset version that busts browser caches on every change.
 */
export const hashFiles = Effect.fn('hashFiles')(function* (files: readonly BundleFile[]) {
  const digest = yield* Digest.Digest;
  const hex = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(Array.join(Array.map(files, contentsOf), '\n')));

  return String.takeLeft(hex, VERSION_LENGTH);
});

/**
 * Code of the entry chunk with the given entry name, or empty when the bundle has none.
 */
export const entryCode = (files: readonly BundleFile[], name: BrowserEntry) => {
  return Option.match(
    Array.findFirst(files, (file) => {
      return file.type === 'chunk' && file.isEntry && file.name === name;
    }),
    {
      onNone: Function.constant(''),
      onSome: contentsOf,
    },
  );
};

/**
 * Whether an output file is served below `/assets/` by its file name: a shared chunk or the stylesheet.
 */
const isServedFile = (file: BundleFile) => {
  return file.type === 'asset' || !file.isEntry;
};

/**
 * Contents of every shared chunk and the stylesheet keyed by file name, as the Worker serves them below `/assets/`.
 */
export const servedFiles = (files: readonly BundleFile[]) => {
  return Record.fromEntries(
    Array.map(Array.filter(files, isServedFile), (file) => {
      return [file.fileName, contentsOf(file)] as const;
    }),
  );
};

/**
 * File name of the page stylesheet, or empty when no entry imports any CSS.
 */
export const stylesheetName = (files: readonly BundleFile[]) => {
  return Option.match(
    Array.findFirst(files, (file) => {
      return file.type === 'asset' && String.endsWith('.css')(file.fileName);
    }),
    {
      onNone: Function.constant(''),
      onSome: (file) => {
        return file.fileName;
      },
    },
  );
};

/**
 * Ids of every module the build's chunks were bundled from, which an edit must reach for the bundle to change.
 */
export const bundledModules = (files: readonly BundleFile[]) => {
  return HashSet.fromIterable(
    Array.flatMap(files, (file) => {
      if (file.type === 'chunk') {
        return file.moduleIds;
      }

      return [];
    }),
  );
};
