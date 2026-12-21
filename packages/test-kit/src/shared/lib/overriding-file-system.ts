import { Array, FileSystem, Predicate, Result, Struct } from 'effect';

/**
 * The core methods of a file system: what `FileSystem.make` takes, all but its type id and the six it derives.
 */
type CoreMethods = Parameters<typeof FileSystem.make>[0];

/**
 * A method `FileSystem.make` derives, with the core methods it reads.
 */
interface Derivation {
  readonly derived: 'exists' | 'glob' | 'readFileString' | 'sink' | 'stream' | 'writeFileString';
  readonly reads: readonly (keyof CoreMethods)[];
}

/**
 * The six methods `FileSystem.make` derives, each with the core methods it reads.
 */
const DERIVATIONS: readonly Derivation[] = [
  {
    derived: 'exists',
    reads: ['access'],
  },
  {
    derived: 'glob',
    reads: ['readDirectoryEntries', 'readLink', 'stat'],
  },
  {
    derived: 'readFileString',
    reads: ['readFile'],
  },
  {
    derived: 'sink',
    reads: ['open'],
  },
  {
    derived: 'stream',
    reads: ['open'],
  },
  {
    derived: 'writeFileString',
    reads: ['writeFile'],
  },
];

/**
 * The given file system with some core methods replaced, as a stand-in for a test that needs a real file system with
 * one method changed.
 *
 * A spread (`{ ...fileSystem, readFile }`) keeps the six derived methods on the wrapped implementation, so
 * `readFileString` never reaches the new `readFile`; `FileSystem.make({ ...fileSystem, readFile })` builds all six
 * again and so discards the wrapped system's own override of a derived method. This builds again only the derived
 * methods that read an overridden core method (`exists` reads `access`, `readFileString` `readFile`, `stream` and
 * `sink` `open`, `writeFileString` `writeFile`, `glob` `readDirectoryEntries`, `readLink` and `stat`) and keeps every
 * other member as the wrapped system has it, its own derived overrides included. The overrides name core methods only:
 * a derived method is overridden by a spread over the result.
 */
export const overridingFileSystem = (fileSystem: FileSystem.FileSystem, overrides: Partial<CoreMethods>): FileSystem.FileSystem => {
  // oxlint-disable-next-line house/prefer-struct-assign -- `Struct.assign` types every key of `Partial` overrides as optional, which is no `FileSystem`
  const replaced: FileSystem.FileSystem = {
    ...fileSystem,
    ...overrides,
  };

  const stale = Array.filterMap(DERIVATIONS, ({ derived, reads }) => {
    if (
      Array.some(reads, (core) => {
        return Predicate.hasProperty(overrides, core);
      })
    ) {
      return Result.succeed(derived);
    }

    return Result.failVoid;
  });

  return Struct.assign(replaced, Struct.pick(FileSystem.make(replaced), stale));
};
