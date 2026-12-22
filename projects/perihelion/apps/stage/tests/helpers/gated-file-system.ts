import { overridingFileSystem } from '@microeinhundert/test-kit';
import { Deferred, Effect, FileSystem } from 'effect';

/**
 * A call a request of a permit line makes on the file system.
 */
type LineCall = 'chmod' | 'link' | 'makeDirectory' | 'open' | 'readDirectory' | 'readFile' | 'remove' | 'rename' | 'stat' | 'writeFile';

/**
 * How a test makes a call: given its kind, the path it is about first and the call itself.
 */
type Around = <Value, Failure, Requirements>(call: LineCall, path: string, made: Effect.Effect<Value, Failure, Requirements>) => Effect.Effect<Value, Failure, Requirements>;

/**
 * A method of a file system whose calls are made as the test says.
 */
const gatedAs = (around: Around) => {
  return <Rest extends readonly unknown[], Value, Failure, Requirements>(call: LineCall, method: (path: string, ...rest: Rest) => Effect.Effect<Value, Failure, Requirements>) => {
    return (path: string, ...rest: Rest) => {
      return around(call, path, method(path, ...rest));
    };
  };
};

/**
 * The real file system, with every call a request of a permit line makes on it made as the test says.
 */
export const gatedFileSystem = (around: Around) => {
  const gated = gatedAs(around);

  return FileSystem.FileSystem.useSync((fileSystem) => {
    return overridingFileSystem(fileSystem, {
      chmod: gated('chmod', fileSystem.chmod),
      link: gated('link', fileSystem.link),
      makeDirectory: gated('makeDirectory', fileSystem.makeDirectory),
      open: gated('open', fileSystem.open),
      readDirectory: gated('readDirectory', fileSystem.readDirectory),
      readFile: gated('readFile', fileSystem.readFile),
      remove: gated('remove', fileSystem.remove),
      rename: gated('rename', fileSystem.rename),
      stat: gated('stat', fileSystem.stat),
      writeFile: gated('writeFile', fileSystem.writeFile),
    });
  });
};

/**
 * A place a request stands at, before one of its calls, until the test lets it on: what the request runs there, what
 * ends once it stands there, and what lets it on.
 */
export const stopOf = Effect.gen(function* () {
  const reached = yield* Deferred.make<void>();
  const open = yield* Deferred.make<void>();

  return {
    letOn: Deferred.succeed(open, undefined),
    reached: Deferred.await(reached),
    stand: Effect.andThen(Deferred.succeed(reached, undefined), Deferred.await(open)),
  };
});
