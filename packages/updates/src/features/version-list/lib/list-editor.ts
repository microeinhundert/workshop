import { absentWhenMissing, thrownText, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Effect, Equal, FileSystem, Function, Match, Option, Path, type Result, Schema } from 'effect';
import { Base64 } from 'effect/encoding';

import { listSigner } from '#src/features/version-list/lib/list-signer.ts';
import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import { readSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import { refused, refusedFolder } from '#src/features/version-list/model/signing-failures.ts';
import { isWordedFault, ListUnsigned } from '#src/features/version-list/model/source-failures.ts';
import type { VersionList } from '#src/features/version-list/model/version-list.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * The files a change of a list is told of.
 */
export interface ListFiles {
  /**
   * The public key that has signed the list as it is, where that is another one than the key that signs it now.
   */
  readonly currentKey: Option.Option<Uint8Array>;
  /**
   * The file of the signed list.
   */
  readonly list: string;
  /**
   * The file of the private key.
   */
  readonly privateKey: string;
}

/**
 * Fails with what is wrong with a list, in words that follow its file.
 */
export const orRefusedList = <Value>(file: string, result: Result.Result<Value, string>) => {
  return Effect.mapError(Effect.fromResult(result), (reason) => {
    return refused(`${file} ${reason}`)(undefined);
  });
};

/**
 * Fails where the folder of a list's file is not there. Ask before an archive is checked, which takes minutes.
 */
export const checkFolder = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.dirname(file);
  const isThere = yield* fileSystem.exists(folder);

  if (!isThere) {
    return yield* refusedFolder(folder)(undefined);
  }
});

/**
 * Why a list is refused, in sentences, and what to do where it only lacks a signature by a key that is known here: no
 * key makes a list of another product, or a file that is none, one to go on with.
 */
const reasonOf = Match.type<unknown>().pipe(
  Match.when(Schema.is(ListUnsigned), ({ message }) => {
    return `${message} Where another key has signed it, name that public key with --current-key`;
  }),
  Match.when(isWordedFault, ({ message }) => {
    return message;
  }),
  Match.orElse((cause) => {
    return `${thrownText(cause)}.`;
  }),
);

/**
 * The text of a list's file, none where there is no file.
 */
const listText = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* absentWhenMissing(fileSystem.readFileString(file));
});

/**
 * Fails where the file of a list no longer holds the text a change began with. Checking an archive takes minutes, and
 * what another command did to the list meanwhile would be undone under a number that is given away already.
 */
const checkUnchanged = Effect.fnUntraced(function* (file: string, text: Option.Option<string>) {
  const now = yield* listText(file);

  if (!Equal.equals(now, text)) {
    return yield* refused(`${file} has changed since it was read, so nothing was signed. Run the command again`)(undefined);
  }
});

/**
 * Makes what reads the signed list of a product off the text of its file. The list has to carry a signature by one of
 * the keys: nobody's change to the file is signed along.
 */
const currentListReader = <Listed extends Version>(product: Product<Listed>) => {
  const verifyList = listVerifier(product);

  return (file: string, text: Option.Option<string>, publicKeys: readonly Uint8Array[]) => {
    return Effect.transposeOption(
      Option.map(text, (signed) => {
        return Effect.mapError(verifyList(signed, publicKeys), ({ cause }) => {
          return refused(`${file} is no list to go on with. ${reasonOf(cause)}`)(cause);
        });
      }),
    );
  };
};

/**
 * Makes what opens the list of a product in a file to change it. `current` is the list as it is, none where there is no
 * file; the key that signs has to have signed it, or the one a person names. `save` signs what the list names from then
 * on, under its next number, writes the file and gives what the person is told. It refuses where the file has changed
 * since it was opened. Make it once, in a module constant.
 */
export const listEditor = <Listed extends Version>(product: Product<Listed>) => {
  const readCurrent = currentListReader(product);
  const signList = listSigner(product);

  return Effect.fn('openList')(function* ({ currentKey, list: file, privateKey }: ListFiles) {
    const key = yield* readSigningKey(privateKey);
    const text = yield* listText(file);
    const current = yield* readCurrent(file, text, Array.append(Option.toArray(currentKey), key.publicKey));

    const last = Option.match(current, {
      onNone: Function.constant(0),
      onSome: ({ sequence }) => {
        return sequence;
      },
    });

    /**
     * Signs the list with these Versions, writes the file and says so.
     */
    const save = Effect.fnUntraced(function* (versions: VersionList<Listed>['versions']) {
      const sequence = last + 1;

      const signed = yield* signList(key, {
        sequence,
        versions,
      });

      yield* checkUnchanged(file, text);
      yield* writeFileAtomic(file, signed);

      return `signed ${file} as number ${sequence} with the key ${Base64.encode(key.publicKey)}`;
    });

    return {
      current,
      save,
    };
  });
};
