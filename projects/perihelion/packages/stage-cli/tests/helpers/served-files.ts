import { hashOf } from '@microeinhundert/perihelion-stage-files';
import { overridingFileSystem } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Function, Number, Option, Ref, Stream } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';

/**
 * The ID a file of the given text has.
 */
export const idOf = (text: string) => {
  return hashOf(Stream.make(new TextEncoder().encode(text)));
};

/**
 * What a server on a port of this machine answers to a path: the text of the file, or the status where it is not 200.
 */
export const fetchedFrom = Effect.fnUntraced(function* (port: string, path: string) {
  const response = yield* HttpClient.get(`http://127.0.0.1:${port}${path}`);

  return yield* HttpClientResponse.matchStatus(response, {
    200: ({ text }) => {
      return text;
    },
    orElse: ({ status }) => {
      return Effect.succeed(`${status}`);
    },
  });
});

/**
 * An open file whose pieces are counted as they are read. Its methods are named one
 * by one, since a spread would leave behind those the platform's file has of its class.
 */
const countedFile = (file: FileSystem.File, count: Ref.Ref<number>): FileSystem.File => {
  return {
    [FileSystem.FileTypeId]: FileSystem.FileTypeId,
    read: file.read.bind(file),
    readAlloc: Function.flow(
      file.readAlloc.bind(file),
      Effect.tap(
        Option.match({
          onNone: Function.constant(Effect.void),
          onSome: ({ length }: Uint8Array) => {
            return Ref.update(count, Number.sum(length));
          },
        }),
      ),
    ),
    seek: file.seek.bind(file),
    stat: file.stat,
    sync: file.sync,
    truncate: file.truncate.bind(file),
    write: file.write.bind(file),
    writeAll: file.writeAll.bind(file),
  };
};

/**
 * Runs an effect whose file system counts the bytes read from the files it opens.
 */
export const countingReads = (count: Ref.Ref<number>) => {
  return Effect.updateService(FileSystem.FileSystem, (fileSystem) => {
    return overridingFileSystem(fileSystem, {
      open: (path, options) => {
        return Effect.map(fileSystem.open(path, options), (file) => {
          return countedFile(file, count);
        });
      },
    });
  });
};
