import { decode, type SourceMapSegment } from '@jridgewell/sourcemap-codec';
import { Array, Effect, Function, Number, Option, Path, pipe, Record, Schema, String, Tuple } from 'effect';
import type { Rolldown } from 'vite-plus';

import type { BundleFile } from '#src/app/vite/browser-bundle.ts';
import { ChunkWithoutSourceMap } from '#src/app/vite/bundle-modules-failures.ts';

/**
 * Where the dev server serves the size of every module of the last browser bundle, as JSON by module name (see
 * {@link moduleSizes}), for the browser tests, which report the modules that grew. Vite keeps paths that start with
 * `/@` to itself, so no route of the Site's matches it.
 */
export const BUNDLE_MODULES_PATH = '/@studio-assets/bundle-modules.json';

/**
 * The size of every module of a browser bundle, by {@link moduleName}: a count of bytes, never negative. The one wire
 * format of {@link BUNDLE_MODULES_PATH}, which the dev server encodes and the browser tests decode.
 */
export const ModuleSizesSchema = Schema.Record(Schema.String, Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)));

/**
 * The size of every module of a browser bundle, by its name.
 */
export type ModuleSizes = typeof ModuleSizesSchema.Type;

/**
 * The folder the browser build writes its output to, relative to the project root; the source maps of its chunks name
 * their sources relative to the chunk's folder in it.
 */
export const OUT_DIR = 'dist';

/**
 * The folder whose modules are a dependency's, named by their path below it.
 */
const NODE_MODULES = '/node_modules/';

/**
 * The name a module of the bundle goes by, the same on every machine and in every build: a dependency's by its path
 * below the last `node_modules/` (`effect/dist/ByteSize.js`), one of the project or a workspace package by its path
 * relative to the project root (`src/app/ui/hydrate-entry.ts`, `../../packages/ui/src/…`), and a virtual module by its
 * id without the `\0` that marks it (`vite/preload-helper.js`); a query is left out.
 */
export const moduleName = Effect.fnUntraced(function* (root: string, source: string) {
  const path = yield* Path.Path;
  const file = pipe(String.split(source, '?'), Array.headNonEmpty, String.replace(/^\0/u, ''));

  if (pipe(file, String.includes(NODE_MODULES))) {
    return Array.lastNonEmpty(String.split(file, NODE_MODULES));
  }

  if (!path.isAbsolute(file)) {
    return file;
  }

  return path.relative(root, file);
});

/**
 * The stretches of one line of a chunk's code that its source map traces to a source, each as the index of the source
 * with its length: from a segment's column to the next segment's, or to the end of the line. Code no source wrote (a
 * segment with no source) counts for none.
 */
const lineStretches = (segments: readonly SourceMapSegment[], lineLength: number) => {
  return Array.flatMap(segments, (segment, index) => {
    const [column, source] = segment;

    const end = pipe(Array.get(segments, index + 1), Option.map(Array.headNonEmpty), Option.getOrElse(Function.constant(lineLength)));

    return pipe(
      Option.fromUndefinedOr(source),
      Option.map((sourceIndex) => {
        return Tuple.make(sourceIndex, end - column);
      }),
      Option.toArray,
    );
  });
};

/**
 * A stretch of a chunk's code: the path of the source it traces to, relative to the chunk, and its length.
 */
type Stretch = readonly [source: string, length: number];

/**
 * The part of a chunk's source map that traces its code to its sources.
 */
type ChunkMap = Pick<NonNullable<Rolldown.OutputChunk['map']>, 'mappings' | 'sources'>;

/**
 * The stretches of a chunk's final code, tree-shaken and minified, that its source map traces to a source, each as the
 * source's path relative to the chunk with its length.
 */
const mappedStretches = (code: string, { mappings, sources }: ChunkMap): readonly Stretch[] => {
  const lines = String.split(code, '\n');

  return Array.flatMap(decode(mappings), (segments, line) => {
    const length = pipe(Array.get(lines, line), Option.map(String.length), Option.getOrElse(Function.constant(0)));

    return Array.flatMap(lineStretches(segments, length), ([sourceIndex, stretch]) => {
      return pipe(
        Array.get(sources, sourceIndex),
        Option.flatMap(Option.fromNullOr),
        Option.map((source) => {
          return Tuple.make(source, stretch);
        }),
        Option.toArray,
      );
    });
  });
};

/**
 * Whether a module of a chunk left code of a file in it: a source or a dependency's, not a virtual module of the
 * bundler (an id marked with `\0`, such as Rolldown's runtime, to which no source map traces).
 */
const holdsFileCode = (chunk: Rolldown.OutputChunk) => {
  return Record.some(chunk.modules, ({ renderedLength }, id) => {
    return renderedLength > 0 && !pipe(id, String.startsWith('\0'));
  });
};

/**
 * A chunk the build gave no source map: none to measure when no file left code in it (Rolldown's runtime chunk, a
 * module emptied to a comment), or a failure naming it, since its modules would otherwise measure nothing and pass
 * every check of the modules kept out of the bundle.
 */
const unmappedChunk = (chunk: Rolldown.OutputChunk): Effect.Effect<readonly Stretch[], ChunkWithoutSourceMap> => {
  if (!holdsFileCode(chunk)) {
    return Effect.succeed([]);
  }

  return Effect.fail(
    ChunkWithoutSourceMap.make({
      message: `The chunk ${chunk.fileName} of the browser bundle has no source map, so its modules cannot be measured.`,
    }),
  );
};

/**
 * The stretches of a chunk's final code that its source map traces to a source, each as the source's path relative to
 * the chunk with its length.
 */
const chunkStretches = (chunk: Rolldown.OutputChunk): Effect.Effect<readonly Stretch[], ChunkWithoutSourceMap> => {
  return Option.match(Option.fromNullOr(chunk.map), {
    onNone: () => {
      return unmappedChunk(chunk);
    },
    onSome: (map) => {
      return Effect.succeed(mappedStretches(chunk.code, map));
    },
  });
};

/**
 * Every stretch of the bundle's chunks traced to a source, each as the source's absolute path with its length.
 */
const bundleStretches = Effect.fnUntraced(function* (files: readonly BundleFile[], root: string) {
  const path = yield* Path.Path;

  const chunks = Array.filter(files, (file) => {
    return file.type === 'chunk';
  });

  const stretches = yield* Effect.forEach(
    chunks,
    (chunk) => {
      const folder = path.join(root, OUT_DIR, path.dirname(chunk.fileName));

      return chunkStretches(chunk).pipe(
        Effect.map(
          Array.map(([source, length]) => {
            return Tuple.make(path.resolve(folder, source), length);
          }),
        ),
      );
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(stretches);
});

/**
 * The code the bundle holds of each of its modules, by {@link moduleName}: the length of the final code of its chunks,
 * tree-shaken and minified, that their source maps trace to it, summed over the chunks it is in. A module the bundle
 * dropped whole is left out.
 */
export const moduleSizes = Effect.fn('moduleSizes')(function* (files: readonly BundleFile[], root: string) {
  const stretches = yield* bundleStretches(files, root);

  const named = yield* Effect.forEach(
    stretches,
    ([source, length]) => {
      return Effect.map(moduleName(root, source), (name) => {
        return Tuple.make(name, length);
      });
    },
    {
      concurrency: 1,
    },
  );

  return pipe(
    Array.filter(named, ([, length]) => {
      return length > 0;
    }),
    Array.groupBy(([name]) => {
      return name;
    }),
    Record.map((entries) => {
      return Number.sumAll(
        Array.map(entries, ([, length]) => {
          return length;
        }),
      );
    }),
  );
});

/**
 * The index of the source a line of a chunk's code starts in: that of the line's first segment that traces to a
 * source; none for a line no source wrote.
 */
const lineSource = (segments: readonly SourceMapSegment[]) => {
  return Array.findFirst(segments, ([, source]) => {
    return Option.fromUndefinedOr(source);
  });
};

/**
 * The source map of a chunk the build gave none: it traces no line to a source.
 */
const NO_MAP: ChunkMap = {
  mappings: '',
  sources: [],
};

/**
 * The module each line of a chunk's code starts in, by {@link moduleName}, line by line: the module its source map
 * traces the line's first mapped stretch to; none for a line no module wrote (a comment, the chunk's exports) or a
 * chunk without a source map. For reading an unminified build, whose top-level statements start lines of their own.
 */
export const lineModules = Effect.fn('lineModules')(function* (chunk: Rolldown.OutputChunk, root: string) {
  const path = yield* Path.Path;
  const folder = path.join(root, OUT_DIR, path.dirname(chunk.fileName));

  const map = Option.getOrElse(Option.fromNullOr(chunk.map), Function.constant(NO_MAP));
  const segments = decode(map.mappings);

  const count = pipe(chunk.code, String.split('\n'), Array.length);

  const lines = Array.makeBy(count, (line) => {
    return pipe(
      Array.get(segments, line),
      Option.flatMap(lineSource),
      Option.flatMap((index) => {
        return Array.get(map.sources, index);
      }),
      Option.flatMap(Option.fromNullOr),
    );
  });

  return yield* Effect.forEach(
    lines,
    (source) => {
      return Effect.transposeOption(
        Option.map(source, (relative) => {
          return moduleName(root, path.resolve(folder, relative));
        }),
      );
    },
    {
      concurrency: 1,
    },
  );
});
