import { Array, Effect, Filter, Function, HashSet, Match, Option, pipe, Record, Result, String, Tuple } from 'effect';
import { Digest } from 'effect/crypto';

import type { BrowserEntry, BundleFile } from '#src/app/vite/browser-bundle.ts';

/**
 * Length of the hex digest prefix used as the asset version.
 */
const VERSION_LENGTH = 16;

/**
 * Source text of an asset, decoding a binary source as UTF-8.
 */
const assetText = (source: string | Uint8Array) => {
  if (String.isString(source)) {
    return source;
  }

  return new TextDecoder().decode(source);
};

/**
 * Contents of one output file: a chunk's code or an asset's source text.
 */
const contentsOf = (file: BundleFile) => {
  return Match.value(file).pipe(
    Match.discriminatorsExhaustive('type')({
      asset: ({ source }) => {
        return assetText(source);
      },
      chunk: ({ code }) => {
        return code;
      },
    }),
  );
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
      return Match.value(file).pipe(
        Match.discriminator('type')('chunk', (chunk) => {
          return chunk.isEntry && chunk.name === name;
        }),
        Match.orElse(Function.constFalse),
      );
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
  return pipe(
    files,
    Array.filterMap((file) => {
      return pipe(
        file,
        Filter.fromPredicate(isServedFile),
        Result.map((served) => {
          return Tuple.make(served.fileName, contentsOf(served));
        }),
      );
    }),
    Record.fromEntries,
  );
};

/**
 * The stylesheet of the build, when an entry imports any CSS.
 */
const stylesheetOf = (files: readonly BundleFile[]) => {
  return Array.findFirst(files, (file) => {
    return file.type === 'asset' && pipe(file.fileName, String.endsWith('.css'));
  });
};

/**
 * File name of the page stylesheet, or empty when no entry imports any CSS.
 */
export const stylesheetName = (files: readonly BundleFile[]) => {
  return Option.match(stylesheetOf(files), {
    onNone: Function.constant(''),
    onSome: (file) => {
      return file.fileName;
    },
  });
};

/**
 * Text of the stylesheet, or empty when no entry imports any CSS.
 */
export const stylesheetText = (files: readonly BundleFile[]) => {
  return Option.match(stylesheetOf(files), {
    onNone: Function.constant(''),
    onSome: contentsOf,
  });
};

/**
 * Ids of every module the build's chunks were bundled from, which an edit must reach for the bundle to change.
 */
export const bundledModules = (files: readonly BundleFile[]) => {
  return HashSet.fromIterable(
    Array.flatMap(files, (file) => {
      return Match.value(file).pipe(
        Match.discriminatorsExhaustive('type')({
          asset: Function.constant([]),
          chunk: ({ moduleIds }) => {
            return moduleIds;
          },
        }),
      );
    }),
  );
};
