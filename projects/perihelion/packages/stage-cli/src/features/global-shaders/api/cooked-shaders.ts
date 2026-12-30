import { Array, ByteSize, Effect, FileSystem, Number, Path, pipe, Stream, String } from 'effect';

import type { EnginePlatform } from '#src/shared/model/engine-platform.ts';

/**
 * What a run of the engine's commandlet leaves: its folder of cooked shaders, and the system they are for.
 */
export interface CookedOutput {
  readonly folder: string;
  readonly platform: EnginePlatform;
}

/**
 * The file the engine writes the global shaders it compiled for a system to, below its
 * folder of cooked shaders: those of the one shader format the stage renders in there.
 */
const cookedFile = ({ name, shaderFormat }: EnginePlatform) => {
  return `${name}/Engine/GlobalShaderCache-${shaderFormat}.bin`;
};

/**
 * How many bytes of a cooked file are read at once: the file is 200 MB, most of it the engine's own shaders.
 */
const PIECE_SIZE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(4));

/**
 * A type's name as a cooked file holds it, which the engine writes as every text: its length with the closing zero in
 * four bytes, the smallest first, its letters and the zero. So a name that is a part of another is not taken for it.
 * The length is written here as one letter, which holds for names of up to 126 letters.
 */
const entryOf = (type: string) => {
  return `${String.String.fromCodePoint(String.length(type) + 1)}\0\0\0${type}\0`;
};

/**
 * What is left to find once a part of a cooked file is read: the types
 * not found so far, and the end of the part, in which a name may begin.
 */
interface Search {
  readonly end: string;
  readonly types: readonly string[];
}

/**
 * The search once the next piece of the file is read as well, keeping as much of its end as the longest name takes.
 */
const searchOn = (longest: number) => {
  return ({ end, types }: Search, piece: string): Search => {
    const text = String.concat(end, piece);

    return {
      end: String.takeRight(text, longest),
      types: Array.filter(types, (type) => {
        return !String.includes(text, entryOf(type));
      }),
    };
  };
};

/**
 * How long the longest name is as a cooked file holds it.
 */
const longestEntry = (types: readonly string[]) => {
  return pipe(
    types,
    Array.map((type) => {
      return String.length(entryOf(type));
    }),
    Number.ReducerMax.combineAll,
  );
};

/**
 * The types, of those given, that the engine's folder of cooked shaders holds no shader of for the system. The engine
 * names a type in its file once it holds one of its shaders, compiled from the source as it is or taken from the cache,
 * whose key is made from that source; it names none that the compiler refused, or that is switched off for the
 * platform. Fails with the platform's error where there is no file.
 */
export const typesMissingFrom = Effect.fn('typesMissingFrom')(function* ({ folder, platform }: CookedOutput, types: readonly string[], pieceSize: number = PIECE_SIZE) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const pieces = fileSystem
    .stream(path.join(folder, cookedFile(platform)), {
      chunkSize: pieceSize,
    })
    .pipe(
      Stream.decodeText({
        encoding: 'latin1',
      }),
    );

  const search = yield* Stream.runFold(
    pieces,
    (): Search => {
      return {
        end: '',
        types,
      };
    },
    searchOn(longestEntry(types)),
  );

  return search.types;
});
