import { absentWhenMissing, hashSources, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Formatter, Function, Option, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';

import type { ProjectFolders } from '#src/features/take/api/project-folders.ts';
import { Ledger } from '#src/features/take/model/ledger.ts';

/**
 * The folders of the stage that decide how it looks.
 */
const LOOKS = ['Config', 'Shaders', 'Source'];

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

  return yield* decodeLedger(Option.getOrElse(text, Function.constant('{}')));
});

/**
 * Writes the ledger, one picture a line in the order of their names.
 */
export const writeLedger = Effect.fn('writeLedger')(function* ({ ledger }: ProjectFolders, entries: Ledger) {
  yield* writeFileAtomic(
    ledger,
    String.concat(
      Formatter.formatJson(entries, {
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

  return yield* textDigest(lines);
});
