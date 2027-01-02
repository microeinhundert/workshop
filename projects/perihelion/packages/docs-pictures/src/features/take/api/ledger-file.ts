import { absentWhenMissing, hashSources, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Formatter, Function, Option, Order, pipe, Record, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';

import type { ProjectFolders } from '#src/features/take/api/project-folders.ts';
import { Ledger } from '#src/features/take/model/ledger.ts';
import { unreadable } from '#src/shared/model/picture-failures.ts';

/**
 * What of the stage decides how it looks; the project file names the engine's version and its plugins.
 */
const LOOKS = ['Config', 'Perihelion.uproject', 'Scores', 'Shaders', 'Source'];

/**
 * A line of a file that is none of the stage's sources: the input settings the
 * editor writes at its start, which git ignores, and the hidden files of a system.
 */
const NO_SOURCE = /(?: {2}Config\/DefaultInput\.ini|[ /]\.[^/]*)$/u;

/**
 * The ledger as its file holds it.
 */
const LedgerText = Schema.fromJsonString(Ledger);

/**
 * Reads the ledger's file.
 */
const decodeLedger = Schema.decodeEffect(LedgerText);

/**
 * The ledger, empty where no picture was taken yet.
 */
export const readLedger = Effect.fn('readLedger')(function* ({ ledger }: ProjectFolders) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* absentWhenMissing(fileSystem.readFileString(ledger));

  return yield* decodeLedger(Option.getOrElse(text, Function.constant('{}'))).pipe(Effect.mapError(unreadable(ledger)));
});

/**
 * The ledger in the order of the pictures' names.
 */
const inNameOrder = (entries: Ledger) => {
  return pipe(
    Record.toEntries(entries),
    Array.sortWith(([name]) => {
      return name;
    }, Order.String),
    Record.fromEntries,
  );
};

/**
 * Writes the ledger in the order of the pictures' names, so that two branches that took different ones merge.
 */
export const writeLedger = Effect.fn('writeLedger')(function* ({ ledger }: ProjectFolders, entries: Ledger) {
  yield* writeFileAtomic(
    ledger,
    String.concat(
      Formatter.formatJson(inNameOrder(entries), {
        space: 2,
      }),
      '\n',
    ),
  );
});

/**
 * The digest of a text.
 */
export const textDigest = Effect.fn('textDigest')((text: string) => {
  return Digest.Digest.use((digest) => {
    return digest.digestHex(Digest.sha256, new TextEncoder().encode(text));
  });
});

/**
 * The digest of the sources that decide how the stage looks.
 */
export const stageDigest = Effect.fn('stageDigest')(function* ({ stage }: ProjectFolders) {
  const lines = yield* hashSources(
    Array.map(LOOKS, (source) => {
      return {
        root: stage,
        source,
      };
    }),
  );

  const sources = Array.filter(String.split(lines, '\n'), (line) => {
    return !NO_SOURCE.test(line);
  });

  return yield* textDigest(Array.join(sources, '\n'));
});
